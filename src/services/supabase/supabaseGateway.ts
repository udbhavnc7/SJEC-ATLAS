/**
 * Structural gateway around a Supabase/PostgREST client.
 *
 * The app deliberately does not import `@supabase/supabase-js` here: the
 * repository only needs a tiny read-only subset, which keeps the bundle lean
 * and lets tests use a plain fake. Pass a real `createClient(url, anonKey)`
 * instance at bootstrap; its query builder is structurally compatible.
 */
export type SupabaseRow = Record<string, unknown>;

export interface SupabaseError {
  message: string;
}

export interface SupabaseListResponse<T> {
  data: T[] | null;
  error: SupabaseError | null;
}

export interface SupabaseSingleResponse<T> {
  data: T | null;
  error: SupabaseError | null;
}

export interface SupabaseFilterBuilder<T> extends PromiseLike<SupabaseListResponse<T>> {
  eq(column: string, value: unknown): SupabaseFilterBuilder<T>;
  in(column: string, values: readonly unknown[]): SupabaseFilterBuilder<T>;
  order(column: string, options?: { ascending?: boolean }): SupabaseFilterBuilder<T>;
  limit(count: number): SupabaseFilterBuilder<T>;
  maybeSingle(): PromiseLike<SupabaseSingleResponse<T>>;
}

export interface SupabaseLikeClient {
  from(table: string): {
    select(columns?: string): SupabaseFilterBuilder<SupabaseRow>;
  };
}

export class SupabaseDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupabaseDataError';
  }
}

export class SupabaseGateway {
  private readonly client: SupabaseLikeClient;

  constructor(client: SupabaseLikeClient) {
    this.client = client;
  }

  async selectAll<T>(table: string): Promise<T[]> {
    const response = await this.client.from(table).select('*');
    if (response.error) throw new SupabaseDataError(response.error.message);
    return (response.data ?? []) as T[];
  }

  async selectWhere<T>(table: string, column: string, value: unknown): Promise<T[]> {
    const response = await this.client.from(table).select('*').eq(column, value);
    if (response.error) throw new SupabaseDataError(response.error.message);
    return (response.data ?? []) as T[];
  }

  async selectIn<T>(table: string, column: string, values: readonly unknown[]): Promise<T[]> {
    if (values.length === 0) return [];
    const response = await this.client.from(table).select('*').in(column, values);
    if (response.error) throw new SupabaseDataError(response.error.message);
    return (response.data ?? []) as T[];
  }

  async selectOrdered<T>(
    table: string,
    column: string,
    options: { ascending?: boolean; limit?: number } = {}
  ): Promise<T[]> {
    let query = this.client.from(table).select('*').order(column, {
      ascending: options.ascending ?? true,
    });
    if (typeof options.limit === 'number') query = query.limit(options.limit);
    const response = await query;
    if (response.error) throw new SupabaseDataError(response.error.message);
    return (response.data ?? []) as T[];
  }
}
