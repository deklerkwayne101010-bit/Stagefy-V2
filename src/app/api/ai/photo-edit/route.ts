// API route for AI Photo Editing (Qwen Image Edit 2511)
import { NextResponse } from 'next/server'
import {
  checkUserCredits,
  reserveCredits,
  refundCredits,
  CREDIT_COSTS,
  canPerformAction
} from '@/lib/credits'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// Request timeout in milliseconds
const REQUEST_TIMEOUT = 120000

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

// Check if running in demo mode (no Supabase configured)
const isDemoMode = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

// Helper to create an abort controller with timeout
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timeoutId: NodeJS.Timeout | null = null
  const abortController = new AbortController()
  timeoutId = setTimeout(() => abortController.abort(), ms)
  const race = Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      abortController.signal.addEventListener('abort', () => reject(new Error('Request timed out')))
    }),
  ])
  return race.finally(() => {
    if (timeoutId) clearTimeout(timeoutId)
  })
}

export async function POST(request: Request) {
  try {
    const { image, referenceImage, prompt } = await request.json()

    // Validate input
    if (!image || !prompt) {
      return NextResponse.json(
        { error: 'Missing required fields: image and prompt' },
        { status: 400 }
      )
    }

    // Demo mode: allow requests without authentication
    let user: any = null
    if (isDemoMode) {
      user = { id: 'demo-user', credits: 10 }
    } else {
      // Get user from Authorization header only
      user = await getUserFromAuthHeader(request)
      if (!user?.id) {
        return NextResponse.json(
          { error: 'Authentication required' },
          { status: 401 }
        )
      }
    }

    const userIdStr = user.id
    const creditCost = CREDIT_COSTS.photo_edit

    // Demo mode: skip credit check and return demo response
    if (isDemoMode) {
      // Simulate processing delay
      await new Promise(resolve => setTimeout(resolve, 2000))

      // Return mock response for demo
      return NextResponse.json({
        outputUrl: null,
        jobId: 'demo-job-' + Date.now(),
        creditsUsed: 0,
        remainingCredits: 50,
        demo: true,
        demoMessage: 'Demo mode: AI photo editing requires Supabase and Replicate API configuration. Set environment variables to enable.',
      })
    }

    // Check if user can perform this action (based on credits)
    const canPerform = await canPerformAction(userIdStr, creditCost)
    
    if (!canPerform.canPerform) {
      return NextResponse.json(
        { error: canPerform.error || 'Cannot perform action' },
        { status: 402 }
      )
    }

    // Reserve credits for the operation (use a single projectId for reserve + refund idempotency)
    const projectId = `photo-${Date.now()}`
    const reservation = await reserveCredits(userIdStr, 'photo_edit', projectId)
    if (!reservation.success) {
      return NextResponse.json(
        { error: reservation.error || 'Failed to reserve credits' },
        { status: 402 }
      )
    }

    try {
      // Call Replicate API for Qwen Image Edit 2511
      // Using the exact format from the model schema
      // Image array: [reference_image, target_image] - order matters for pose transfer
      
      const imageArray = referenceImage 
        ? [referenceImage, image]  // [pose/template, target] - matches curl example
        : [image]
      
      const inputPayload = {
        image: imageArray,
        prompt: prompt,
        go_fast: true,
        output_format: 'jpg',
        output_quality: 90,
        aspect_ratio: 'match_input_image',
      }

      const response = await withTimeout(
        fetch('https://api.replicate.com/v1/models/qwen/qwen-image-edit-2511/predictions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.REPLICATE_API_TOKEN}`,
            'Content-Type': 'application/json',
            'Prefer': 'wait',  // Wait for prediction to complete
          },
          body: JSON.stringify({ input: inputPayload }),
        }),
        REQUEST_TIMEOUT
      )

      if (!response.ok) {
        const errorText = await response.text()
        console.error('Replicate API error:', response.status, errorText)
        throw new Error(`Replicate API failed (${response.status})`)
      }

      const prediction = await response.json()
      console.log('Replicate prediction:', prediction)

      // Check prediction status before returning output
      if (prediction.status === 'failed' || prediction.status === 'canceled') {
        console.error('Replicate prediction failed:', prediction.status, prediction.error)
        throw new Error(`Replicate prediction ${prediction.status}: ${prediction.error || 'Unknown error'}`)
      }

      if (!prediction.output) {
        console.error('Replicate prediction returned no output, status:', prediction.status)
        throw new Error('Replicate prediction completed but returned no output')
      }

      // Success! Return response
      return NextResponse.json({
        outputUrl: prediction.output,
        jobId: prediction.id,
        creditsUsed: creditCost,
        remainingCredits: await checkUserCredits(userIdStr),
        isWatermarked: false,
      })
    } catch (aiError: any) {
      console.error('AI processing error:', aiError)
      
      // Refund credits on failure (use same projectId as reservation for idempotency)
      await refundCredits(userIdStr, 'photo_edit', projectId)
      
      // Return real error instead of faking success
      return NextResponse.json(
        { error: aiError.message || 'AI processing failed' },
        { status: 502 }
      )
    }
  } catch (error) {
    console.error('Photo edit error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
