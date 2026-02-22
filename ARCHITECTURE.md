# Architecture Overview

## System Design

```
┌─────────────────────────────────────────────────────┐
│                    User Browser                      │
├─────────────────────────────────────────────────────┤
│  ChatInterface.tsx                                  │
│  - useUser() from Clerk                             │
│  - useChat() from @ai-sdk/react                     │
│  - useSupabase functions                            │
└──────────────┬──────────────────────────────────────┘
               │
            ┌──▼─────────────────────────────────────┐
            │   Clerk Authentication                 │
            │   - Sign-in/Sign-up                    │
            │   - User ID management                 │
            │   - JWT tokens                         │
            └──┬──────────────────────────────────────┘
               │
               ├─────────────────────────────────────┐
               │                                     │
        ┌──────▼──────┐                  ┌──────────▼────────────┐
        │   Featherless API              │  Supabase Backend     │
        │   - AI responses               │  - User chats         │
        │   - Model inference            │  - Chat persistence   │
        └─────────────┘                  │  - RLS security       │
                                         └───────────────────────┘
```

## Data Flow: Saving a Chat

```
User sends message
  ↓
ChatInterface.handleSend()
  ↓
useChat hook sends to /api/chat
  ↓
Featherless API generates response
  ↓
setMessages() updates local state
  ↓
useEffect triggers saveChat()
  ↓
saveChat() calls Supabase upsert
  ↓
Supabase saves to 'chats' table
  with user_id = Clerk user ID
```

## Data Flow: Loading Chats on Login

```
User logs in with Clerk
  ↓
ChatInterface detects useUser() change
  ↓
useEffect calls getUserChats(user.id)
  ↓
Load all chats for this user from Supabase
  ↓
setSessions() populates sidebar
  ↓
Load first chat's messages
  ↓
Display chat to user
```

## File Organization

### Client-side Files

**ChatInterface.tsx** - Main component
- Handles chat UI
- Manages state with useState
- Uses Clerk's useUser hook
- Calls Supabase functions on mount and message change
- Handles local state updates

**components/chat/** - Chat subcomponents
- ChatInput.tsx - Message input
- MessageList.tsx - Chat history
- MessageBubble.tsx - Individual message

### Server/Utility Files

**lib/supabase/client.ts** - Browser client
```typescript
Creates Supabase client with ANON key
Used in components for safe operations
RLS policies enforce security
```

**lib/supabase/server.ts** - Admin client
```typescript
Uses SERVICE_ROLE key (server-side only)
For admin operations if needed
NOT exposed to browser
```

**lib/supabase/chats.ts** - Business logic
```typescript
saveChat() - Insert or update chat
loadChat() - Fetch single chat
getUserChats() - List all user chats
deleteChat() - Remove chat
```

### Authentication Files

**app/page.tsx** - Protected home
```typescript
Uses auth() from Clerk
Server-side redirect to /sign-in if not authenticated
```

**app/sign-in/[[...sign-in]]/page.tsx** - Clerk sign-in UI
**app/sign-up/[[...sign-up]]/page.tsx** - Clerk sign-up UI

**middleware.ts** - Authentication middleware
```typescript
Clerk middleware for route protection
Auto-attaches session info to requests
```

**app/layout.tsx** - Root layout
```typescript
Wraps app with ClerkProvider
Enables Clerk features globally
```

## Database Schema

### chats table

```sql
id (TEXT, PRIMARY KEY)
  - Generated chat ID from client
  - Example: chat-1713543210000-abc123

user_id (TEXT, NOT NULL, INDEXED)
  - Clerk user ID
  - Example: user_abc123xyz
  - Used for filtering user's chats

title (TEXT, NOT NULL)
  - Auto-generated from first message
  - Truncated to keep sidebar clean

messages (JSONB, NOT NULL)
  - Array of UI message objects
  - Stored as JSON for flexibility
  - Example: [{"id": "msg-1", "role": "user", "parts": [...]}]

created_at (TIMESTAMP)
  - When chat was first created
  - Auto-set by database

updated_at (TIMESTAMP)
  - When chat was last modified
  - Updated on every message save
  - Used for sorting recent chats
```

### Indexes

```sql
idx_chats_user_id
  - Speeds up: SELECT * FROM chats WHERE user_id = ?
  - Used when loading user's chat list

idx_chats_updated_at DESC
  - Speeds up: SELECT * FROM chats ORDER BY updated_at DESC
  - Used when sorting recent chats
```

## Security Model

### Row-Level Security (RLS)

```sql
SELECT: user_id = auth.uid()
  └─ User can only read their chats

INSERT: user_id = auth.uid()
  └─ User can only create chats under their ID

UPDATE: user_id = auth.uid()
  └─ User can only update their own chats

DELETE: user_id = auth.uid()
  └─ User can only delete their own chats
```

### Authentication Chain

```
1. User logs in with Clerk
   ↓
2. Clerk generates JWT token
   ↓
3. Token stored in browser/HttpOnly cookie
   ↓
4. ChatInterface reads user ID from Clerk
   ↓
5. Supabase calls include Anon key
   ↓
6. RLS policies check user_id matches
   ↓
7. Only matching chats are returned
```

## API Routes

### /api/chat (POST)
- From ChatInterface via useChat
- Sends user message + files
- Calls Featherless API
- Returns AI response
- No Supabase interaction (handled by component)

## State Management

### Local State (React)
- `messages` - Current chat messages (from useChat)
- `sessions` - List of user's chats
- `activeChatId` - Currently selected chat
- `mounted` - For theme hydration

### Cloud State (Supabase)
- Full chat history with messages
- Created/updated timestamps
- Indexed for fast retrieval

### User State (Clerk)
- User ID
- Email
- Profile info
- Authentication status

## Error Handling

### Save Chat Errors
- Caught in useEffect with try/catch
- Logged to console
- User doesn't lose data (messages still in state)
- Retry on next message

### Load Chat Errors
- User sees "No saved chats" message
- Fresh chat started
- Graceful fallback

### Delete Chat Errors
- Error logged to console
- Chat remains in local state
- After fix, user can try again

## Performance Optimizations

### Debounced Saves
```typescript
setTimeout(saveToSupabase, 1000)
  └─ Only saves after 1 second of inactivity
  └─ Prevents excessive writes
  └─ Reduces Supabase costs
```

### Indexed Queries
```
idx_chats_user_id
  └─ Fast lookup of all user chats
  
idx_chats_updated_at DESC
  └─ Fast sorting of recent first
```

### Lazy Loading
- Only load selected chat's full messages
- Chat list only shows metadata
- Messages loaded on-demand when switching

## Environment Variables

### Public (Safe to expose)
```
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
NEXT_PUBLIC_VAPI_PUBLIC_KEY
FEATHERLESS_API_KEY (for /api/chat route)
```

### Secret (Server-side only)
```
CLERK_SECRET_KEY
SUPABASE_SERVICE_ROLE_KEY
```

## Deployment Considerations

### Environment Setup
- Copy `.env.local` to `.env` or `.env.production`
- Update Clerk dashboard for production domain
- Update Supabase dashboard for production URL
- Update CORS settings in Supabase

### Database Backups
- Supabase automatically backs up data
- Configure backup retention in dashboard
- Test restore procedures

### Monitoring
- Monitor Supabase dashboard for errors
- Check Clerk logs for auth issues
- Add logging to saveChat/loadChat failures

## Future Enhancements

1. **Real-time Updates**
   - Use Supabase realtime subscriptions
   - Multi-device sync

2. **Chat Sharing**
   - Modify RLS to allow shared chats
   - Add share_with table

3. **Full-text Search**
   - Add search index to messages
   - Implement search component

4. **Chat Export**
   - Export to PDF/JSON
   - Implement download button

5. **Rate Limiting**
   - Add API rate limiting
   - Prevent abuse

6. **Analytics**
   - Track chat creation
   - Monitor feature usage
   - Improve UX based on data
