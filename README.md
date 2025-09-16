# Simple Auth App

A minimal authentication system built with Next.js, Firebase, and NextAuth.js.

## Features

- 🔐 Email/Password Authentication
- 🔑 Google OAuth Integration
- 🛡️ Secure Session Management
- 🚀 Next.js 15 with App Router
- 🎨 Tailwind CSS Styling
- 📱 Responsive Design
- 🧪 Jest Testing Setup
- 🔒 Security Features (Rate Limiting, HTTPS)

## Tech Stack

- **Framework**: Next.js 15+ with App Router
- **Authentication**: NextAuth.js v5 + Firebase Auth
- **State Management**: Zustand
- **Form Handling**: React Hook Form + Zod
- **Styling**: Tailwind CSS
- **Testing**: Jest + Testing Library
- **TypeScript**: Strict configuration

## Project Structure

```
src/
├── app/                 # Next.js App Router pages
│   ├── layout.tsx      # Root layout
│   ├── page.tsx        # Home page
│   ├── login/          # Login page
│   └── dashboard/      # Protected dashboard
├── components/         # React components
│   ├── ui/            # Reusable UI components
│   └── auth/          # Authentication components
└── lib/               # Utilities and configuration
    ├── stores/        # Zustand stores
    └── utils/         # Helper functions
```

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Set up environment variables:
   ```bash
   cp .env.example .env.local
   ```

3. Configure Firebase and NextAuth settings in `.env.local`

4. Run the development server:
   ```bash
   npm run dev
   ```

5. Run tests:
   ```bash
   npm test
   ```

## Environment Variables

Required environment variables (see `.env.example`):

- `NEXTAUTH_URL` - Your app URL
- `NEXTAUTH_SECRET` - NextAuth secret key
- `FIREBASE_API_KEY` - Firebase API key
- `FIREBASE_AUTH_DOMAIN` - Firebase auth domain
- `FIREBASE_PROJECT_ID` - Firebase project ID
- `GOOGLE_CLIENT_ID` - Google OAuth client ID
- `GOOGLE_CLIENT_SECRET` - Google OAuth client secret

## Development

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run lint` - Run ESLint
- `npm test` - Run Jest tests
- `npm run test:watch` - Run tests in watch mode

## License

MIT
# auth-module
