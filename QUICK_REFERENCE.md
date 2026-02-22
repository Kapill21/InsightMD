# Quick Reference Guide

## 🚀 Quick Start (1, 2, 3 Steps)

### Step 1: Create Supabase Table (5 minutes)
1. Go to https://app.supabase.com
2. Click **SQL Editor** → **New Query**
3. Copy & paste this SQL:

```sql
-- Create chats table
CREATE TABLE IF NOT EXISTS chats (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_chats_user_id ON chats(user_id);
CREATE INDEX IF NOT EXISTS idx_chats_updated_at ON chats(updated_at DESC);

-- Enable Row Level Security
ALTER TABLE chats ENABLE ROW LEVEL SECURITY;

-- RLS Policy 1: Users can view their own chats
CREATE POLICY "Users can view their own chats"
  ON chats FOR SELECT
  USING (auth.uid()::text = user_id);

-- RLS Policy 2: Users can create their own chats
CREATE POLICY "Users can create their own chats"
  ON chats FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- RLS Policy 3: Users can update their own chats
CREATE POLICY "Users can update their own chats"
  ON chats FOR UPDATE
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

-- RLS Policy 4: Users can delete their own chats
CREATE POLICY "Users can delete their own chats"
  ON chats FOR DELETE
  USING (auth.uid()::text = user_id);
```

4. Click **Run**

### Step 2: Test the App
```bash
npm run dev
```
Visit `http://localhost:3000`

### Step 3: Sign Up & Chat
- Sign up with Clerk
- Send a message
- Refresh page - message persists! ✅

---

## 📝 What Each File Does

| File | Purpose |
|------|---------|
| `lib/supabase/client.ts` | Browser connection to Supabase |
| `lib/supabase/server.ts` | Admin connection to Supabase |
| `lib/supabase/chats.ts` | Save/load/delete chat functions |
| `components/chat/ChatInterface.tsx` | Main chat UI + state management |
| `app/page.tsx` | Home page (requires auth) |
| `app/sign-in/...` | Clerk sign-in page |
| `app/sign-up/...` | Clerk sign-up page |
| `app/layout.tsx` | Root layout with Clerk provider |
| `middleware.ts` | Auth middleware |
| `.env.local` | API keys (already configured) |

---

## 🔑 Key Functions

### Save Chat
```typescript
await saveChat(userId, chatId, title, messages)
// Saves to Supabase, auto-runs on message send
```

### Load Chat
```typescript
const chat = await loadChat(userId, chatId)
// Gets full chat with messages from Supabase
```

### List User's Chats
```typescript
const chats = await getUserChats(userId)
// Gets all chats for this user (no messages)
```

### Delete Chat
```typescript
await deleteChat(userId, chatId)
// Removes chat from Supabase
```

---

## 🔐 How Security Works

1. **User logs in with Clerk** → Gets unique `user_id`
2. **All chats saved with `user_id`** → Tied to that user
3. **RLS policies in Supabase** → Only user can see their chats
4. **No cross-user access** → User A can't see User B's chats

---

## 🐛 Common Issues & Fixes

| Issue | Solution |
|-------|----------|
| Stuck on sign-in | Check Clerk keys in `.env.local` |
| Chats not saving | Check Supabase table exists |
| "RLS violation" error | Disable RLS temporarily: `ALTER TABLE chats DISABLE ROW LEVEL SECURITY;` |
| Can't build | Run `npm install` and `npm run build` |
| Port 3000 in use | Kill process or use `npm run dev -- -p 3001` |

---

## 📊 Data Structure

### Chats Table in Supabase
```
id: "chat-1713543210000-abc123"
user_id: "user_2a7CZwM5K4mN..."  (from Clerk)
title: "I have a severe headache..."
messages: [
  { id: "msg-1", role: "user", parts: [{type: "text", text: "..."}] },
  { id: "msg-2", role: "assistant", parts: [{type: "text", text: "..."}] },
  ...
]
created_at: "2024-02-21T10:30:00Z"
updated_at: "2024-02-21T10:35:00Z"
```

---

## 💻 Development Commands

```bash
# Start dev server
npm run dev

# Build for production
npm run build

# Run linter
npm run lint

# Check for TypeScript errors
npx tsc --noEmit
```

---

## 🛣️ User Journey

```
1. User visits http://localhost:3000
   ↓ (not signed in)
2. Redirected to /sign-in
   ↓
3. Signs up with email/password or OAuth
   ↓ (Clerk creates user_id)
4. Redirected to home page
   ↓
5. ChatInterface loads user's chats from Supabase
   ↓
6. User sends message
   ↓ (AI responds)
7. Message saved to Supabase under user_id
   ↓
8. Chat persists across browser refresh
```

---

## 📚 Full Guides Available

- **SETUP_COMPLETE.md** - What was set up & next steps
- **CLERK_SUPABASE_SETUP.md** - Detailed setup instructions
- **ARCHITECTURE.md** - System design & technical details
- **SUPABASE_SETUP.md** - Database-specific setup

---

## 🎯 Success Checklist

- [ ] Clerk keys in `.env.local` ✅
- [ ] Supabase keys in `.env.local` ✅
- [ ] Supabase `chats` table created ✅
- [ ] `npm run dev` works without errors
- [ ] Can sign up with Clerk
- [ ] Can send a message
- [ ] Message persists after refresh
- [ ] Can see chat in sidebar after new message
- [ ] Can delete a chat
- [ ] Can switch between chats

---

## 🆘 Support

**For Clerk Issues**: https://clerk.com/docs
**For Supabase Issues**: https://supabase.com/docs
**For Next.js Issues**: https://nextjs.org/docs

---

## 🎉 You're Ready!

Everything is set up. Just create the Supabase table and you're good to go! 🚀
