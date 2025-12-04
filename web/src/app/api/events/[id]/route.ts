import { createClient } from "@/utils/supabase/server";
import { NextResponse } from "next/server";

import type { Database } from "@/types/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 輔助函數：(與 route.ts 中的版本相同)
 * If user doesn't exist in User table, create them automatically.
 */
async function getPublicUserId(supabase: SupabaseClient<Database>): Promise<number> {
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    throw new Error("User not authenticated");
  }

  if (!authUser.email) {
    throw new Error("Authenticated user does not have an email.");
  }

  // Try to find existing user
  const { data: publicUsers, error: profileError } = await supabase
    .from("User")
    .select("id")
    .eq("email", authUser.email)
    .limit(1);

  if (profileError) {
    console.error("Error fetching public user profile:", profileError.message);
    throw new Error("Error fetching user profile.");
  }

  // If user exists, return their ID
  if (publicUsers && publicUsers.length > 0) {
    return publicUsers[0].id;
  }

  // User doesn't exist in User table, create them
  console.log("User not found in User table, creating record for:", authUser.email);
  const { data: newUser, error: insertError } = await supabase
    .from("User")
    .insert({
      email: authUser.email,
      username: authUser.email.split('@')[0], // Use email prefix as default username
      password_hash: '' // Supabase auth handles password
    })
    .select("id")
    .single();

  if (insertError || !newUser) {
    console.error("Error creating user profile:", insertError?.message);
    throw new Error("Failed to create user profile.");
  }

  return newUser.id;
}

/**
 * PATCH /api/events/[id]
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const _params = await params;
  const entryId = _params.id;
  let publicUserId: number;

  try {
    publicUserId = await getPublicUserId(supabase);
  } catch (err: unknown) {
    let errorMessage = "Unauthorized";
    if (err instanceof Error) {
      errorMessage = err.message;
    }
    return NextResponse.json({ error: errorMessage }, { status: 401 });
  }

  const { status } = await request.json();

  if (typeof status !== "boolean") {
    return NextResponse.json(
      { error: "Invalid 'status' field; expected boolean" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("Calendar")
    .update({ status: status })
    .eq("id", entryId)
    .eq("user_id", publicUserId)
    .select();

  if (error) {
    console.error("Error updating event:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data || data.length === 0) {
    return NextResponse.json({ error: "Entry not found or user unauthorized" }, { status: 404 });
  }

  return NextResponse.json(data);
}
