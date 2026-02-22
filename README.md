# InsightMD - Clinical Symptom Triage Assistant

A modern clinical decision support tool that provides differential diagnoses, triage guidance, and drug interaction checking powered by AI. Features voice input, medical image analysis, and persistent chat history.

## Features

- **Clinical Symptom Triage**: AI-powered differential diagnosis recommendations
- **Drug Interaction Checking**: Real-time medication compatibility analysis
- **Medical Image Analysis**: Upload and analyze clinical images
- **Voice Input**: Dictate symptoms and notes using voice-to-text
- **Persistent Chat History**: Save and retrieve consultations (authenticated users)
- **Guest Mode**: Use without authentication with session-based caching
- **User Authentication**: Secure login with Clerk
- **Dark/Light Mode**: Theme switching for comfortable workflows

## Tech Stack

- **Frontend**: Next.js 16, React 19, TypeScript, Tailwind CSS
- **AI Model**: Featherless Gemma 3 27B (text & image)
- **Authentication**: Clerk
- **Database**: Supabase PostgreSQL
- **Voice**: Vapi AI transcription
- **Styling**: Shadcn UI components

## Quick Start

### Prerequisites

- Node.js 18+
- npm/yarn
- API keys for: Featherless, Vapi, Clerk, Supabase

### Installation

```bash
# Clone the repository
git clone <repo-url>
cd InsightMD

# Install dependencies
npm install

# Set up environment variables (see below)
cp .env.local.example .env.local

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to use the app.

## Environment Variables

Create a `.env.local` file in the root directory with the following keys:

### AI & Voice Services

```
# Featherless API (Gemma 3 27B model)
# Get your key: https://featherless.ai/dashboard
FEATHERLESS_API_KEY=your_featherless_api_key

# Vapi Voice Transcription
# Get your key: https://dashboard.vapi.ai -> Account -> API Keys
NEXT_PUBLIC_VAPI_PUBLIC_KEY=your_vapi_public_key
```

### Authentication (Clerk)

```
# Get keys from: https://dashboard.clerk.com -> API Keys
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key
```

### Database (Supabase)

```
# Get keys from: https://supabase.com -> Project Settings -> API
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

## Usage

### For Guests (No Login)
- Access the app without signing in
- Chat history is cached in browser localStorage for current session only
- Refreshing the page keeps your current chat
- Creating a new chat clears the previous one

### For Authenticated Users
- Sign in with Clerk (email/password or OAuth)
- All chats are saved to Supabase database
- Access chat history from sidebar
- Switch between past consultations anytime
- Full message history persists across sessions

## Building for Production

```bash
npm run build
npm start
```

## Project Structure

```
InsightMD/
├── app/                    # Next.js app directory
│   ├── layout.tsx         # Root layout with providers
│   ├── page.tsx           # Home/chat page
│   ├── api/chat/          # AI chat API endpoint
│   ├── sign-in/           # Clerk sign-in page
│   └── sign-up/           # Clerk sign-up page
├── components/
│   ├── chat/              # Chat UI components
│   │   ├── ChatInterface.tsx
│   │   ├── ChatInput.tsx
│   │   ├── MessageList.tsx
│   │   └── ...
│   ├── ui/                # Shadcn UI components
│   └── ThemeProvider.tsx
├── lib/
│   ├── supabase/          # Database utilities
│   │   ├── client.ts
│   │   ├── chats.ts
│   │   └── server.ts
│   ├── ai/                # AI integration
│   │   ├── system-prompt.ts
│   │   ├── tools.ts
│   │   └── model.ts
│   └── utils.ts
├── hooks/
│   └── useVoiceInput.ts   # Voice input hook
└── types/                 # TypeScript types
```

## License

MIT








