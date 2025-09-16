# Firebase Setup Guide

This guide will walk you through setting up Firebase Authentication for the Simple Auth App.

## Step 1: Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Create a project" or "Add project"
3. Enter project name: `simple-auth-app` (or your preferred name)
4. Choose whether to enable Google Analytics (optional for this project)
5. Click "Create project"

## Step 2: Enable Authentication

1. In your Firebase project dashboard, click "Authentication" in the left sidebar
2. Click "Get started" if this is your first time
3. Go to the "Sign-in method" tab

### Enable Email/Password Authentication

1. Click on "Email/Password" provider
2. Toggle "Enable" to ON
3. Leave "Email link (passwordless sign-in)" disabled for now
4. Click "Save"

### Enable Google Authentication

1. Click on "Google" provider
2. Toggle "Enable" to ON
3. Enter your project support email (required)
4. Click "Save"
5. **Important**: Note down the Web client ID and Web client secret - you'll need these for your `.env.local` file

## Step 3: Create Web App

1. In your Firebase project dashboard, click the gear icon (⚙️) next to "Project Overview"
2. Select "Project settings"
3. Scroll down to "Your apps" section
4. Click the web icon (`</>`) to add a web app
5. Enter app nickname: `simple-auth-app-web`
6. Check "Also set up Firebase Hosting" (optional)
7. Click "Register app"

## Step 4: Get Configuration

After registering your web app, you'll see a configuration object like this:

```javascript
const firebaseConfig = {
  apiKey: "AIzaSyC...",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project-id",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef123456"
};
```

## Step 5: Configure Environment Variables

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```

2. Fill in your Firebase configuration in `.env.local`:
   ```env
   # NextAuth Configuration
   NEXTAUTH_URL=http://localhost:3000
   NEXTAUTH_SECRET=your-random-secret-key-here

   # Firebase Configuration (from Step 4)
   FIREBASE_API_KEY=AIzaSyC...
   FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   FIREBASE_PROJECT_ID=your-project-id
   FIREBASE_STORAGE_BUCKET=your-project.appspot.com
   FIREBASE_MESSAGING_SENDER_ID=123456789
   FIREBASE_APP_ID=1:123456789:web:abcdef123456

   # Google OAuth Configuration (from Step 2)
   GOOGLE_CLIENT_ID=your-google-client-id.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-google-client-secret
   ```

## Step 6: Generate NextAuth Secret

Generate a secure random string for NEXTAUTH_SECRET:

```bash
openssl rand -base64 32
```

Or use an online generator: https://generate-secret.vercel.app/32

## Step 7: Configure Google OAuth (Additional Setup)

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select your Firebase project (it should be automatically created)
3. Go to "APIs & Services" > "Credentials"
4. Find your OAuth 2.0 Client ID (created by Firebase)
5. Click to edit it
6. Add authorized redirect URIs:
   - `http://localhost:3000/api/auth/callback/google` (for development)
   - `https://yourdomain.com/api/auth/callback/google` (for production)

## Step 8: Test Configuration

1. Start your development server:
   ```bash
   npm run dev
   ```

2. Check that Firebase is properly configured by visiting the app
3. No errors should appear in the console related to Firebase configuration

## Security Notes

- Never commit `.env.local` to version control
- Use different Firebase projects for development and production
- Regularly rotate your NEXTAUTH_SECRET
- Configure Firebase Security Rules for production use

## Troubleshooting

### Common Issues:

1. **"Firebase: No Firebase App '[DEFAULT]' has been created"**
   - Check that all environment variables are set correctly
   - Ensure `.env.local` is in the project root

2. **Google OAuth not working**
   - Verify authorized redirect URIs in Google Cloud Console
   - Check that GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are correct

3. **"Invalid API key"**
   - Verify FIREBASE_API_KEY is correct
   - Check that the API key has the necessary permissions

## Next Steps

After completing this setup:
1. The Firebase configuration will be ready for integration
2. Proceed with Task 2.2: Configure Firebase SDK
3. Test authentication flows in development

---

**Note**: This setup creates a development environment. For production deployment, you'll need to:
- Create a separate Firebase project for production
- Configure production domain in Firebase Authentication settings
- Update environment variables for production deployment
