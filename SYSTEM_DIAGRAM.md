# InsightMD System Diagram

## Authentication & Data Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                         Your Browser                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │         ChatInterface.tsx Component                      │  │
│  ├──────────────────────────────────────────────────────────┤  │
│  │ • useUser() → Get Clerk user ID                         │  │
│  │ • useChat() → Manage conversation                       │  │
│  │ • useEffect → Auto-save to Supabase                     │  │
│  │ • Messages displayed in MessageList                     │  │
│  └────┬─────────────────────────────────────────────────┬──┘  │
│       │                                                 │       │
│       ▼                                                 ▼       │
│  Save to Supabase                             Featherless API  │
│  (when user sends message)                   (AI responses)    │
│                                                                 │
└────┬──────────────────────────────────────────────────────┬────┘
     │                                                      │
     │                              Featherless.ai:3000
     │                                      │
     │                    ┌──────────────────▼──────────┐
     │                    │    Featherless LLM API      │
     │                    │  (Gemma 3 27B Model)        │
     │                    └─────────────────────────────┘
     │
     │
     ▼
┌──────────────────────────────────────────────────────────────┐
│  Supabase Cloud Database                                     │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  TABLE: chats                                        │  │
│  ├──────────────────────────────────────────────────────┤  │
│  │  id (PK)         │ chat-1713543210000-abc123        │  │
│  │  user_id         │ user_2a7CZwM5K4mN... (Clerk)   │  │
│  │  title           │ I have a severe headache...      │  │
│  │  messages (JSON) │ [{role: "user", ...}, ...]      │  │
│  │  created_at      │ 2024-02-21T10:30:00Z            │  │
│  │  updated_at      │ 2024-02-21T10:35:00Z            │  │
│  │                  │                                  │  │
│  │  Indexes:        │ idx_chats_user_id               │  │
│  │                  │ idx_chats_updated_at DESC       │  │
│  │                  │                                  │  │
│  │  RLS Policies:   │ SELECT: user_id = auth.uid()   │  │
│  │                  │ INSERT: user_id = auth.uid()   │  │
│  │                  │ UPDATE: user_id = auth.uid()   │  │
│  │                  │ DELETE: user_id = auth.uid()   │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
└──────────────────────────────────────────────────────────────┘

Separated by User (Clerk user_id):

User A's Chats:                User B's Chats:
- Chat 1 (user_A)             - Chat 1 (user_B)
- Chat 2 (user_A)             - Chat 2 (user_B)
- Chat 3 (user_A)             - Chat 3 (user_B)
```

## Sign-In/Sign-Up Flow

```
User visits: http://localhost:3000
        │
        ▼
┌─────────────────────────┐
│   app/page.tsx          │
│   (Home Page)           │
│   auth() check          │
└────┬────────────────────┘
     │
     ├─ Is Authenticated?
     │
     ├─ YES ──▶ Show ChatInterface
     │
     └─ NO ──▶ Redirect to /sign-in
                        │
                        ▼
              ┌──────────────────────────┐
              │  Clerk Sign-In Page      │
              │  app/sign-in/.../page    │
              └────┬───────────────────┬─┘
                   │                   │
                   ▼                   ▼
           Sign In with:         Don't have account?
           - Email               │
           - Password            ▼
           - Google          Clerk Sign-Up Page
           - GitHub          app/sign-up/.../page
                            │
                            ├─ Create email
                            ├─ Set password
                            └─ Verify email (optional)
                                    │
                                    ▼
                            ┌────────────────────┐
                            │ Clerk creates      │
                            │ user_id            │
                            │ (e.g., user_2a7C) │
                            └────┬───────────────┘
                                 │
                                 ▼
                        Redirect to /
                        (Home Page)
                                 │
                                 ▼
                    ┌─────────────────────────┐
                    │  ChatInterface loads    │
                    │  user's chats from      │
                    │  Supabase               │
                    └─────────────────────────┘
```

## Message Save Flow (With Timing)

```
User types message and clicks Send
        │
        ├─ t=0ms: ChatInterface.handleSend()
        │
        ├─ t=10ms: sendMessage() to /api/chat
        │
        ├─ t=50ms: Featherless API receives request
        │          │
        │          ▼
        │          AI Model processes
        │          (0.5-2 seconds)
        │          │
        │          ▼
        │          Returns response
        │
        ├─ t=100ms: useChat hook updates messages state
        │           (messages now show both user + assistant)
        │
        ├─ t=101ms: useEffect detects messages change
        │
        ├─ t=101ms: setTimeout(saveToSupabase, 1000) starts
        │           (Debouncing: waits for more changes)
        │
        ├─ t=1100ms: saveToSupabase() executes
        │            (if no more changes in last 1 second)
        │
        └─ t=1150ms: Supabase saves to chats table ✅
                     Chat now persisted in cloud
```

## User Authentication Verification

```
Session Check (happens on each request):

┌─────────────────────────────────────┐
│  middleware.ts runs                 │
│  ClerkMiddleware()                  │
└────┬────────────────────────────────┘
     │
     ├─ Has Clerk session?
     │
     ├─ YES:
     │  └─ Allow request
     │     Attach auth object
     │
     └─ NO:
        └─ Redirect to /sign-in
           (unless already on public route)
```

## Component Hierarchy

```
layout.tsx
├─ ClerkProvider
│   └─ ThemeProvider
│       └─ page.tsx (Home)
│           └─ ChatInterface
│               ├─ Header
│               │  └─ (Theme toggle, badges)
│               ├─ Sidebar
│               │  ├─ New Chat button
│               │  └─ Recent Chats List
│               │      └─ ChatSession
│               │          ├─ Chat title
│               │          ├─ Last updated
│               │          └─ Delete button
│               ├─ Main Content
│               │  ├─ Welcome screen (no messages)
│               │  │  └─ Sample suggestions
│               │  └─ MessageList (with messages)
│               │      └─ MessageBubble[]
│               └─ ChatInput
│                  ├─ Text input
│                  ├─ File picker
│                  └─ Send button
```

## Environment & Configuration

```
.env.local (Your Machine)
├─ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ✅
├─ CLERK_SECRET_KEY ✅
├─ NEXT_PUBLIC_SUPABASE_URL ✅
├─ NEXT_PUBLIC_SUPABASE_ANON_KEY ✅
├─ SUPABASE_SERVICE_ROLE_KEY ✅
├─ FEATHERLESS_API_KEY ✅
└─ NEXT_PUBLIC_VAPI_PUBLIC_KEY ✅

Vercel Deployment
├─ Copy all env vars to Vercel project settings
├─ Add custom domain in Clerk dashboard
├─ Update OAuth redirect URIs
└─ Deploy! 🚀
```

## Error Handling Flows

```
Chat Save Fails:
     │
     ├─ Network error
     │  └─ Retry on next message
     │
     ├─ RLS policy blocks (user_id mismatch)
     │  └─ Check Supabase JWT claims
     │
     └─ Table doesn't exist
        └─ Create table with SQL migration

Chat Load Fails:
     │
     ├─ Supabase unreachable
     │  └─ Show "loading..." then "empty"
     │
     ├─ RLS policy blocks
     │  └─ No chats visible
     │
     └─ Wrong credentials
        └─ Check keys in .env.local
```

---

## 🎯 Summary

**Frontend**: ChatInterface React component with Clerk auth
**Backend**: Supabase PostgreSQL database with RLS
**AI**: Featherless API for chat responses
**Auth**: Clerk for user management
**Security**: Row-level security prevents cross-user access

All chats saved to the cloud automatically! ☁️
