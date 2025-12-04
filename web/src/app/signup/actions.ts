'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { createClient } from '@/utils/supabase/server' 


export async function signup(formData: { email?: string; password?: string; username?: string }) {
  const supabase = await createClient()
  const form_data = {
    email: formData?.email as string,
    password: formData?.password as string,
  }

  // First check if user already exists
  const { data: existingUser } = await supabase
    .from('User')
    .select('*')
    .eq('email', form_data.email)
    .maybeSingle();

  if (existingUser) {
    return { error: { message: 'An account with this email already exists' } };
  }

  // Attempt to sign up
  const { error: signupError, data: signupData } = await supabase.auth.signUp(form_data)
  if (signupError) {
    // Format the error message to be more user-friendly
    let errorMessage = signupError.message;
    if (errorMessage.includes('Password should be')) {
      errorMessage = 'Password must be at least 6 characters long';
    } else if (errorMessage.includes('Invalid email')) {
      errorMessage = 'Please enter a valid email address';
    }
    return { error: { message: errorMessage } };
  }

  if (!signupData.user) {
    return { error: { message: 'Failed to create account' } };
  }

  try {
    // Insert the user into the User table
    const { data: insertData, error: insertError } = await supabase
      .from('User')
      .insert({
        email: form_data.email,
        username: formData?.username as string,
        password_hash: '' // Supabase auth handles password, this field can be empty
      })
      .select()
      .single();

    if (insertError) {
      return {
        error: {
          message: 'Failed to create user profile. Please try again.'
        }
      };
    }

    revalidatePath('/', 'layout')
    return { success: true };
  } catch (error) {
    return {
      error: {
        message: 'An unexpected error occurred. Please try again.'
      }
    };
  }
}