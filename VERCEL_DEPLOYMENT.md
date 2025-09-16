# Vercel Deployment Plan

## Overview
Deploy your Next.js authentication app to Vercel with full support for API routes, middleware, and server-side features.

## Prerequisites
- Vercel account
- GitHub repository
- Firebase project configured

## Deployment Methods

### Method 1: GitHub Integration (Recommended)

1. **Push to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/yourusername/nextjs-login.git
   git push -u origin main
   ```

2. **Import to Vercel**
   - Go to [vercel.com](https://vercel.com)
   - Click "Import Project"
   - Connect GitHub account
   - Select your repository
   - Framework preset: Next.js (auto-detected)
   - Click Deploy

### Method 2: Vercel CLI

1. **Install Vercel CLI**
   ```bash
   npm install -g vercel
   ```

2. **Login and Deploy**
   ```bash
   vercel login
   vercel --prod
   ```

## Configuration

### 1. Environment Variables

Add these in Vercel Dashboard → Project → Settings → Environment Variables:

```
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id

NEXTAUTH_URL=https://your-app.vercel.app
NEXTAUTH_SECRET=your_secret_key
```

### 2. Vercel Configuration

Create `vercel.json`:

```json
{
  "framework": "nextjs",
  "buildCommand": "npm run build",
  "outputDirectory": ".next",
  "installCommand": "npm install",
  "devCommand": "npm run dev",
  "regions": ["iad1"],
  "functions": {
    "src/pages/api/**/*.ts": {
      "maxDuration": 30
    }
  },
  "headers": [
    {
      "source": "/api/(.*)",
      "headers": [
        {
          "key": "Cache-Control",
          "value": "no-cache, no-store, must-revalidate"
        }
      ]
    }
  ]
}
```

### 3. Update Firebase Auth Domain

In Firebase Console → Authentication → Settings → Authorized domains:
- Add your Vercel domain: `your-app.vercel.app`
- Add custom domain if you have one

## Deployment Process

### Auto-Deploy Setup
- **Production**: Pushes to `main` branch auto-deploy to production
- **Preview**: Pull requests auto-deploy to preview URLs
- **Development**: Other branches deploy to development URLs

### Manual Deploy
```bash
# Deploy to production
vercel --prod

# Deploy preview
vercel

# Check deployment status
vercel ls
```

## Post-Deployment

### 1. Domain Configuration
- Add custom domain in Vercel Dashboard
- Update Firebase authorized domains
- Update NEXTAUTH_URL environment variable

### 2. Testing Checklist
- [ ] Home page loads
- [ ] User registration works
- [ ] User login works
- [ ] Protected routes redirect correctly
- [ ] API routes function properly
- [ ] Middleware executes correctly

### 3. Performance Optimization
- Enable Vercel Analytics
- Configure Edge Functions if needed
- Set up monitoring alerts

## Environment-Specific Configuration

### Production Environment
- Use production Firebase project
- Set secure NEXTAUTH_SECRET
- Configure custom domain
- Enable Vercel Pro features if needed

### Preview/Staging
- Can use same Firebase project with different domain
- Separate environment variables if needed
- Test new features before production

## Monitoring and Maintenance

### Vercel Dashboard Features
- Real-time logs
- Performance metrics
- Error tracking
- Deployment history
- Analytics

### Recommended Setup
- Enable Web Vitals monitoring
- Set up deployment notifications
- Configure team access if needed
- Set up branch protection rules

## Benefits of Vercel for Next.js

✅ **Full Next.js Support**
- API routes work perfectly
- Middleware execution
- Server-side rendering
- Image optimization

✅ **Developer Experience**
- Automatic deployments
- Preview deployments for PRs
- Instant rollbacks
- Built-in monitoring

✅ **Performance**
- Global CDN
- Edge functions
- Automatic optimization
- Zero-config setup

✅ **Security**
- Environment variables encryption
- Automatic HTTPS
- DDoS protection
- SOC 2 compliance

## Troubleshooting

### Common Issues
1. **Environment Variables**: Ensure all variables are set in Vercel Dashboard
2. **Firebase Domains**: Add Vercel domain to Firebase authorized domains
3. **Build Errors**: Check build logs in Vercel Dashboard
4. **API Routes**: Verify API routes work in preview deployments first

### Support Resources
- Vercel Documentation
- Next.js deployment guides
- Firebase integration guides
- Community forums

Your Next.js auth app will have full functionality on Vercel with zero configuration needed!