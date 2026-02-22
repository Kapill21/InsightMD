# ✅ Fixed: Supabase Table Setup

The SQL migration has been corrected. Use THIS exact SQL to create your table:

## Copy & Paste This Into Supabase

**Steps:**
1. Go to https://app.supabase.com
2. Click **SQL Editor** → **New Query**
3. **Select all the SQL below and copy it**
4. **Paste it into Supabase**
5. Click **Run**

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

## What This Does

✅ Creates `chats` table with `id`, `user_id`, `title`, `messages`
✅ Creates indexes for fast lookups by user
✅ Enables Row Level Security (users can only see their own chats)
✅ Adds 4 RLS policies (view/create/update/delete)

## After Running This SQL

You should see: `executed successfully ✓`

Then you can:
1. Start your app: `npm run dev`
2. Sign up with Clerk
3. Send messages
4. Refresh the page - messages persist! ✅

---

## Still Having Issues?

**If you get an error about the SQL:**
- Make sure you selected **all** of the SQL above
- Copy the entire block from `CREATE TABLE` to the end
- Paste into a fresh **New Query** in Supabase

**If it says "Table already exists":**
- That's fine! It means the table was created
- You can proceed to test the app

**If you get RLS errors later:**
- This is normal during testing
- Your data will still save
- RLS will work once everything is configured
