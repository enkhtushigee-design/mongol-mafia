export function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL байхгүй байна. .env.local файлыг README-ийн зааврын дагуу тохируулна уу."
    );
  }
  return url;
}

export function getSupabaseAnonKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY байхгүй байна. .env.local файлыг README-ийн зааврын дагуу тохируулна уу."
    );
  }
  return key;
}

export function getSupabaseServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY байхгүй байна (зөвхөн серверт хэрэглэгдэнэ). .env.local файлыг тохируулна уу."
    );
  }
  return key;
}
