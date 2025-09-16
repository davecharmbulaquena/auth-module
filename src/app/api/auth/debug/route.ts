/**
 * Debug endpoint to check OAuth configuration
 */

import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const host = request.headers.get('host') || 'localhost:3000'
  const protocol = host.includes('localhost') ? 'http' : 'https'
  const baseUrl = `${protocol}://${host}`

  const debugInfo = {
    environment: process.env.NODE_ENV,
    nextAuthUrl: process.env.NEXTAUTH_URL,
    googleClientId: process.env.GOOGLE_CLIENT_ID ? `Set (${process.env.GOOGLE_CLIENT_ID?.substring(0, 20)}...)` : 'Not set',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ? 'Set' : 'Not set',
    nextAuthSecret: process.env.NEXTAUTH_SECRET ? 'Set' : 'Not set',
    allowedDomains: process.env.ALLOWED_EMAIL_DOMAINS || 'Not set (all domains allowed)',
    currentUrl: request.url,
    baseUrl,
    headers: {
      host: request.headers.get('host'),
      origin: request.headers.get('origin'),
      referer: request.headers.get('referer'),
    },
    requiredRedirectUris: [
      `${baseUrl}/api/auth/callback/google`,
      `${process.env.NEXTAUTH_URL}/api/auth/callback/google`
    ],
    instructions: {
      step1: "Go to Google Cloud Console: https://console.cloud.google.com/",
      step2: "Navigate to: APIs & Services > Credentials",
      step3: "Find your OAuth 2.0 Client ID and click edit",
      step4: "Add these URIs to 'Authorized redirect URIs':",
      uris: [
        `${baseUrl}/api/auth/callback/google`,
        `${process.env.NEXTAUTH_URL}/api/auth/callback/google`
      ]
    }
  }

  return NextResponse.json(debugInfo, { status: 200 })
}
