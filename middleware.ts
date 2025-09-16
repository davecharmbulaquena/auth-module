import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { auth } from '@/lib/auth-simple'

// Simple middleware that doesn't interfere with authentication
export default auth(async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Allow all auth routes to pass through without interference
  if (pathname.startsWith('/api/auth/')) {
    console.log('🔓 Allowing auth route:', pathname)
    return NextResponse.next()
  }

  // Get session
  const session = await auth()
  const isAuthenticated = !!session?.user

  // Protect dashboard route
  if (pathname.startsWith('/dashboard') && !isAuthenticated) {
    const loginUrl = new URL('/login', req.url)
    loginUrl.searchParams.set('callbackUrl', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Redirect authenticated users away from login/register pages
  if ((pathname === '/login' || pathname === '/register') && isAuthenticated) {
    return NextResponse.redirect(new URL('/dashboard', req.url))
  }

  console.log('🔓 Allowing route:', pathname, 'authenticated:', isAuthenticated)
  return NextResponse.next()
}) as any

// Configure which routes the middleware should run on
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder files
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
