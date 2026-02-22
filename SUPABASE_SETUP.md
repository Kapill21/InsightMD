# Supabase Setup Instructions

## 1. Create the Chats Table

Go to your Supabase dashboard and run the SQL migration:

1. Click on "SQL Editor" in the left sidebar
2. Click "New Query"
3. Copy the contents from `lib/supabase/migrations.sql`
4. Run the query

## 2. Important: Set Up Custom JWT Claims

For Row Level Security (RLS) to work properly with Clerk user IDs, you need to set up a custom JWT claim:

1. Go to your Supabase dashboard
2. Click "Authentication" → "JWT Templates"
3. Click "Create Template" or edit the existing one
4. Add this custom claim:
   ```json
   {
     "user_id": "user.id"
   }
   ```

## 3. Update RLS Policies (if needed)

If you're using Clerk's user ID format directly, you might need to update the RLS policies:

Replace `current_user_id()` with your actual user ID claim. Check your Supabase logs if RLS is blocking queries.

## 4. Test the Connection

Your app is now ready! When a user logs in with Clerk, their chats will be automatically saved to Supabase under their user ID.

## Notes

- Chats are stored as JSONB in Supabase for flexibility
- All chats are automatically indexed by user_id for fast retrieval
- Messages are stored as JSON strings but can be queried if needed
- Row Level Security ensures users can only access their own chats
