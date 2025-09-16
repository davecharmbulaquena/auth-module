import Link from 'next/link'

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <div className="z-10 max-w-5xl w-full items-center justify-between font-mono text-sm">
        <h1 className="text-4xl font-bold text-center mb-8">
          Simple Auth App
        </h1>
        <p className="text-center text-muted-foreground mb-8">
          A minimal authentication system built with Next.js, Firebase, and NextAuth.js
        </p>
        <div className="flex justify-center gap-4">
          <Link
            href="/login"
            className="bg-blue-600 text-white hover:bg-blue-700 px-6 py-3 rounded-md font-medium transition-colors"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="bg-green-600 text-white hover:bg-green-700 px-6 py-3 rounded-md font-medium transition-colors"
          >
            Create Account
          </Link>
        </div>
      </div>
    </main>
  )
}
