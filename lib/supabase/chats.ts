import { createSupabaseBrowserClient } from './client';
import { UIMessage } from 'ai';

export interface ChatSession {
  id: string;
  user_id: string;
  title: string;
  messages: UIMessage[];
  created_at: string;
  updated_at: string;
}

export async function saveChat(userId: string, chatId: string, title: string, messages: UIMessage[]) {
  try {
    const { data, error } = await createSupabaseBrowserClient()
      .from('chats')
      .upsert(
        {
          id: chatId,
          user_id: userId,
          title,
          messages: JSON.stringify(messages),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select();

    if (error) {
      console.error('Error saving chat:', error);
      throw error;
    }

    return data;
  } catch (error) {
    console.error('Error in saveChat:', error);
    throw error;
  }
}

export async function loadChat(userId: string, chatId: string) {
  try {
    const { data, error } = await createSupabaseBrowserClient()
      .from('chats')
      .select('*')
      .eq('id', chatId)
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      // PGRST116 is "no rows returned"
      console.error('Error loading chat:', error);
      throw error;
    }

    if (data) {
      return {
        ...data,
        messages: typeof data.messages === 'string' ? JSON.parse(data.messages) : data.messages,
      };
    }

    return null;
  } catch (error) {
    console.error('Error in loadChat:', error);
    throw error;
  }
}

export async function getUserChats(userId: string) {
  try {
    const { data, error } = await createSupabaseBrowserClient()
      .from('chats')
      .select('id, title, updated_at, created_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('Error loading chats:', error);
      throw error;
    }

    return data || [];
  } catch (error) {
    console.error('Error in getUserChats:', error);
    throw error;
  }
}

export async function deleteChat(userId: string, chatId: string) {
  try {
    const { error } = await createSupabaseBrowserClient()
      .from('chats')
      .delete()
      .eq('id', chatId)
      .eq('user_id', userId);

    if (error) {
      console.error('Error deleting chat:', error);
      throw error;
    }
  } catch (error) {
    console.error('Error in deleteChat:', error);
    throw error;
  }
}
