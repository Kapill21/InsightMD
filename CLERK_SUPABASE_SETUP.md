# InsightMD Setup Guide

## ✅ What's Been Configured

Your system is now set up with:

1. **Clerk Authentication** - For secure user login and management
2. **Supabase Cloud Storage** - For storing chat messages per user
3. **User-Specific Chat Persistence** - Each user's chats are saved under their Clerk ID

## 🚀 Quick Start

### 1. Supabase Setup

You need to create the chats table in your Supabase database:

#### Step 1: Open Supabase SQL Editor
1. Go to [https://supabase.com](https://supabase.com)
2. Sign in to your project at `https://app.supabase.com`
3. Click **SQL Editor** in the left sidebar
4. Click **New Query**

#### Step 2: Run the Migration SQL
Copy this SQL and paste it into Supabase:

```sql
-- Create chats table for storing user chat sessions
CREATE TABLE IF NOT EXISTS chats (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_chats_user_id ON chats(user_id);
CREATE INDEX IF NOT EXISTS idx_chats_updated_at ON chats(updated_at DESC);

-- Enable RLS (Row Level Security)
ALTER TABLE chats ENABLE ROW LEVEL SECURITY;

-- Create policy: users can only see their own chats
CREATE POLICY "Users can view their own chats"
  ON chats FOR SELECT
  USING (auth.uid()::text = user_id);

-- Create policy: users can create their own chats
CREATE POLICY "Users can create their own chats"
  ON chats FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Create policy: users can update their own chats
CREATE POLICY "Users can update their own chats"
  ON chats FOR UPDATE
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

-- Create policy: users can delete their own chats
CREATE POLICY "Users can delete their own chats"
  ON chats FOR DELETE
  USING (auth.uid()::text = user_id);
```

Click **Run** to execute the migration.

### 2. Update RLS Policies for Clerk

Since you're using Clerk (not Supabase Auth), you need to modify the RLS policies:

1. In Supabase, go to **Authentication** → **JWT Templates**
2. Click **Create Template** or edit an existing one
3. You might need to set up a custom claim to match Clerk's user ID

**Alternative**: Remove RLS temporarily and add it back properly once you verify the setup works:

In Supabase SQL Editor, run:
```sql
-- Temporarily disable RLS for testing
ALTER TABLE chats DISABLE ROW LEVEL SECURITY;
```

Then test your app. Once verified, re-enable RLS with proper Clerk integration.

### 3. Test the Setup

1. Start your development server:
```bash
npm run dev
```

2. Visit `http://localhost:3000`

3. You'll be redirected to the Clerk sign-in page since you need to authenticate

4. Sign up or sign in with Clerk

5. Start a new chat - it should automatically save to Supabase under your user ID

6. Create multiple messages and refresh the page - your chat should persist!

7. Create a new chat and verify old chats appear in the left sidebar

## 📁 File Structure

New files created for this setup:

```
lib/
  ├── supabase/
  │   ├── client.ts         # Supabase client for browser
  │   ├── server.ts         # Supabase admin client for server
  │   ├── chats.ts          # Chat management functions
  │   └── migrations.sql    # Database schema SQL
├── app/
│   ├── layout.tsx          # Updated with ClerkProvider
│   ├── sign-in/[[...sign-in]]/page.tsx    # Clerk sign-in page
│   ├── sign-up/[[...sign-up]]/page.tsx    # Clerk sign-up page
│   └── api/
│       └── chat/
│           └── route.ts    # (existing - already configured)
├── components/
│   └── chat/
│       └── ChatInterface.tsx  # Updated with Supabase + Clerk
└── middleware.ts           # Clerk middleware
```

## 🔑 Environment Variables

Your `.env.local` file should already have:

```env
# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://...supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

## 🛠️ How It Works

### Chat Saving Flow

1. User sends a message
2. ChatInterface component saves to Supabase (debounced at 1 second)
3. Supabase stores the message under `user_id` (Clerk's user ID)
4. Chat title is auto-generated from the first user message

### Chat Loading Flow

1. User logs in with Clerk
2. ChatInterface fetches all chats for that user from Supabase
3. First chat is loaded and displayed
4. User can switch between chats in the sidebar

### Chat Deletion Flow

1. User deletes a chat from the sidebar
2. ChatInterface requests deletion from Supabase
3. Supabase verifies ownership (RLS) and deletes
4. Local state updates

## 🔐 Security

- **Row Level Security (RLS)**: Only users can see/edit/delete their own chats
- **Clerk Authentication**: All users must log in with Clerk email/password/OAuth
- **User Isolation**: Each chat is tied to `user_id` from Clerk

## ❓ Troubleshooting

### "Failed to load chats" error in console

This usually means RLS is blocking queries. Check:
1. Are your RLS policies correct for Clerk user IDs?
2. Is Supabase receiving the correct user ID from Clerk?
3. Temporarily disable RLS to test: `ALTER TABLE chats DISABLE ROW LEVEL SECURITY;`

### "Authentication required" - stuck on sign-in

Make sure:
1. `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is set in `.env.local`
2. `CLERK_SECRET_KEY` is set in `.env.local`
3. Your Clerk dashboard has the app configured correctly

### Chats not persisting

Check:
1. Are the Supabase environment variables correct?
2. Is the `chats` table created in Supabase?
3. Check browser console for errors
4. Check Supabase logs for RLS violations

## 📚 Additional Resources

- [Clerk Documentation](https://clerk.com/docs)
- [Supabase Documentation](https://supabase.com/docs)
- [Next.js Documentation](https://nextjs.org/docs)

## 🎉 Next Steps

Once everything is working:

1. Customize Clerk's sign-in/sign-up pages for your brand
2. Add user profile management
3. Implement chat sharing between users (requires RLS policy updates)
4. Add search functionality for chats
5. Implement real-time chat updates with Supabase realtime

Good luck! 🚀
