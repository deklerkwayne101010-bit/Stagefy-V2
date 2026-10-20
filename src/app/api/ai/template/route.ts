// API route for AI Template Builder (GPT Image 2.5 Sunburst on Replicate)
import { NextResponse } from 'next/server'
import {
  checkUserCredits,
  reserveCredits,
  refundCredits,
  CREDIT_COSTS,
  canPerformAction
} from '@/lib/credits'
import { createClient } from '@supabase/supabase-js'
import { getAdminClient } from '@/lib/supabase'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// Helper to get user from Authorization header
async function getUserFromAuthHeader(request: Request) {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null
  }

  const token = authHeader.replace('Bearer ', '')
  const client = createClient(supabaseUrl, supabaseAnonKey)

  try {
    const { data: { user }, error } = await client.auth.getUser(token)
    if (error || !user) return null
    return user
  } catch {
    return null
  }
}

// Check if running in demo mode (server-side check)
// Demo mode if critical API keys are missing
const isDemoMode = !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.REPLICATE_API_TOKEN

// Also check public config
const hasPublicSupabase = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

console.log('API Environment check:', {
  isDemoMode,
  hasPublicSupabase,
  hasServiceKey: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
  hasReplicateToken: !!process.env.REPLICATE_API_TOKEN
})

// GPT Image 2.5 Sunburst model on Replicate
const TEMPLATE_IMAGE_MODEL = 'openai/gpt-image-2.5-sunburst'

// Model variant (quality tier) per template version
const QUALITY_BY_VERSION: Record<string, 'medium' | 'high'> = {
  standard: 'medium',
  pro: 'high',
}

export async function POST(request: Request) {
  try {
    const { images, type, prompt, customOptions, version } = await request.json()

    // Validate input
    if (!images || images.length === 0) {
      return NextResponse.json(
        { error: 'Missing required fields: images' },
        { status: 400 }
      )
    }

    // Determine version (default to standard)
    const templateVersion = version || 'standard'
    const isPro = templateVersion === 'pro'

    // GPT Image 2.5 Sunburst quality: standard = medium, pro = high
    const quality = QUALITY_BY_VERSION[templateVersion] || 'medium'

    // Set credit cost based on version
    const creditCost = isPro ? 5 : 3

    // Get user from Authorization header only
    const user = await getUserFromAuthHeader(request)
    if (!user?.id) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }

   const userIdStr = user.id

   console.log('User authenticated:', userIdStr)

   // Track generation timing
   const startTime = Date.now()

   // Check if running in demo mode (skip if user is authenticated and API keys exist)
   if (isDemoMode && !process.env.REPLICATE_API_TOKEN) {
     // Simulate processing delay
     await new Promise(resolve => setTimeout(resolve, 2000))

     // Return mock response for demo
     return NextResponse.json({
       outputUrl: null,
       jobId: 'demo-job-' + Date.now(),
       creditsUsed: 0,
       remainingCredits: 50,
       demo: true,
       demoMessage: 'Demo mode: Template generation requires Supabase and Replicate API configuration. Set environment variables to enable.',
     })
   }

    // Check if user can perform this action (credits only)
    const canPerform = await canPerformAction(userIdStr, creditCost)
    
    if (!canPerform.canPerform) {
      return NextResponse.json(
        { error: canPerform.error || 'Cannot perform action' },
        { status: 402 }
      )
    }

    // Reserve credits using template_generation operation
    // The actual credit amount is determined by creditCost variable based on version
    const reservation = await reserveCredits(userIdStr, 'template_generation', `template-${Date.now()}`, creditCost)
    if (!reservation.success) {
      return NextResponse.json(
        { error: reservation.error || 'Failed to reserve credits' },
        { status: 402 }
      )
    }

    try {
      let gptImageInput: any

      const finalPrompt = prompt || 'Create a professional listing template'

      // GPT Image 2.5 Sunburst unified input — quality tier distinguishes standard (medium) vs pro (high)
      gptImageInput = {
        prompt: finalPrompt,
        input_images: images && images.length > 0 ? images : [],
        quality: quality,
        aspect_ratio: '1:1',
        output_format: 'png',
        background: 'auto',
        moderation: 'auto',
        number_of_images: 1,
      }

      console.log(`Using ${TEMPLATE_IMAGE_MODEL} — quality: ${quality} (${templateVersion})`)

      // Call Replicate API for template generation
      // Use async polling approach for longer running generations
      const response = await fetch(`https://api.replicate.com/v1/models/${TEMPLATE_IMAGE_MODEL}/predictions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.REPLICATE_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          input: gptImageInput,
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error('Replicate API error:', response.status, errorText)
        throw new Error(`Failed to create template: ${response.status}`)
      }

      let prediction = await response.json()
      console.log(`${TEMPLATE_IMAGE_MODEL} response:`, prediction)

      // Poll for completion if prediction is not yet complete
      if (prediction.status === 'starting' || prediction.status === 'processing') {
        console.log('Prediction status:', prediction.status, '- polling for completion...')
        
        const maxAttempts = 60 // Poll for up to 60 attempts
        let attempts = 0
        
        while (prediction.status !== 'succeeded' && prediction.status !== 'failed' && attempts < maxAttempts) {
          await new Promise(resolve => setTimeout(resolve, 5000)) // Wait 5 seconds between polls
          
          const statusResponse = await fetch(`https://api.replicate.com/v1/predictions/${prediction.id}`, {
            headers: {
              'Authorization': `Bearer ${process.env.REPLICATE_API_TOKEN}`,
            }
          })
          
          prediction = await statusResponse.json()
          console.log('Prediction status:', prediction.status)
          attempts++
        }
      }

      console.log(`${TEMPLATE_IMAGE_MODEL} output:`, prediction.output)

      // Check if prediction succeeded
      if (prediction.status === 'failed') {
        throw new Error(`Template generation failed: ${prediction.error || 'Unknown error'}`)
      }

      // Success! Return response
      // Different models return output differently
      let outputUrl = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output
      
      // Check if outputUrl is valid
      if (!outputUrl || typeof outputUrl !== 'string') {
        console.error('Invalid output URL:', outputUrl)
        return NextResponse.json({ 
          outputUrl: null,
          error: 'Failed to generate image - no output received',
          debug: prediction 
        })
      }
      
      console.log('Generated image URL:', outputUrl)
      
      // Upload to Supabase storage for permanent URL
      try {
        const adminClient = getAdminClient()
        if (adminClient && outputUrl && !outputUrl.includes('example.com')) {
          // Download the image from Replicate
          const imageResponse = await fetch(outputUrl)
          if (imageResponse.ok) {
            const imageBuffer = Buffer.from(await imageResponse.arrayBuffer())
            const fileName = `templates/${userIdStr}/${Date.now()}.png`

            const { error: uploadError } = await adminClient.storage
              .from('ai-outputs')
              .upload(fileName, imageBuffer, {
                contentType: 'image/png',
                upsert: true,
              })

            if (!uploadError) {
              const { data: publicUrl } = adminClient.storage
                .from('ai-outputs')
                .getPublicUrl(fileName)
              outputUrl = publicUrl.publicUrl
              console.log('Uploaded template to storage:', outputUrl)
            } else {
              console.error('Failed to upload template:', uploadError)
            }
          }
        }
       } catch (uploadErr) {
         console.error('Error uploading to storage:', uploadErr)
         // Continue with original URL if upload fails
       }

       // Save generation record to database
       try {
         const adminClient = getAdminClient()
         if (adminClient) {
           const generationTimeMs = Date.now() - startTime
           const { error: insertError } = await (adminClient as any)
             .from('template_generations')
             .insert({
               user_id: userIdStr,
               prompt: prompt || '',
               output_url: outputUrl,
               credit_cost: creditCost,
               status: 'completed',
               agent_profile_included: false,
               images_used: images.map((url: string, idx: number) => ({
                 url,
                 placeholder_id: `image_${idx}`,
               })),
               generation_type: type, // Store template type for categorization
               generation_time_ms: generationTimeMs,
               completed_at: new Date().toISOString(),
             })

           if (insertError) {
             console.error('Failed to save template generation:', insertError)
           } else {
             console.log('Saved template generation record for user:', userIdStr)
           }
         }
       } catch (dbErr) {
         console.error('Error saving generation to database:', dbErr)
       }

       return NextResponse.json({
         outputUrl: outputUrl,
         jobId: prediction.id,
         creditsUsed: creditCost,
         remainingCredits: await checkUserCredits(userIdStr),
         isWatermarked: false,
       })
    } catch (aiError) {
      // Refund credits on failure - use same operation, pass the actual credit cost
      await refundCredits(userIdStr, 'template_generation', `template-${Date.now()}`, creditCost)
      
      // Return mock response for demo
      return NextResponse.json({
        outputUrl: 'https://example.com/template.jpg',
        jobId: 'demo-job-' + Date.now(),
        creditsUsed: 0,
        remainingCredits: await checkUserCredits(userIdStr),
        isWatermarked: true,
        demo: true,
      })
    }
  } catch (error) {
    console.error('Template generation error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
