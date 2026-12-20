// Generated from the isolated ROYAL-DEMO Supabase project. Do not hand-edit.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admin_audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          target_id: string | null
          target_type: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      demo_benefit_rules: {
        Row: {
          code: string
          created_at: string
          eligibility_days: number
          is_active: boolean
          title: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          eligibility_days: number
          is_active?: boolean
          title: string
        }
        Update: {
          code?: string
          created_at?: string
          eligibility_days?: number
          is_active?: boolean
          title?: string
        }
        Relationships: []
      }
      demo_claims: {
        Row: {
          claim_type: string
          claimed_at: string
          demo_credit_amount: number
          id: string
          idempotency_key: string
          purchase_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claim_type: string
          claimed_at?: string
          demo_credit_amount?: number
          id?: string
          idempotency_key: string
          purchase_id?: string | null
          user_id: string
        }
        Update: {
          claim_type?: string
          claimed_at?: string
          demo_credit_amount?: number
          id?: string
          idempotency_key?: string
          purchase_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_claims_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "vip_purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_credit_ledger: {
        Row: {
          amount_delta: number
          created_at: string
          created_by: string | null
          entry_type: string
          id: string
          idempotency_key: string
          note: string
          reference_id: string | null
          unit: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_delta: number
          created_at?: string
          created_by?: string | null
          entry_type: string
          id?: string
          idempotency_key: string
          note?: string
          reference_id?: string | null
          unit?: string
          user_id: string
        }
        Update: {
          amount_delta?: number
          created_at?: string
          created_by?: string | null
          entry_type?: string
          id?: string
          idempotency_key?: string
          note?: string
          reference_id?: string | null
          unit?: string
          user_id?: string
        }
        Relationships: []
      }
      demo_requests: {
        Row: {
          created_at: string
          demo_credit_amount: number
          id: string
          reference_note: string
          request_type: string
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          demo_credit_amount: number
          id?: string
          reference_note?: string
          request_type: string
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          demo_credit_amount?: number
          id?: string
          reference_note?: string
          request_type?: string
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      demo_wallets: {
        Row: {
          balance: number
          created_at: string
          unit: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          unit?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          unit?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_status: string
          created_at: string
          display_name: string
          id: string
          invitation_code: string | null
          phone_e164: string | null
          phone_verified_at: string | null
          referred_by_code: string | null
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          created_at?: string
          display_name?: string
          id: string
          invitation_code?: string | null
          phone_e164?: string | null
          phone_verified_at?: string | null
          referred_by_code?: string | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          account_status?: string
          created_at?: string
          display_name?: string
          id?: string
          invitation_code?: string | null
          phone_e164?: string | null
          phone_verified_at?: string | null
          referred_by_code?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          role?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      vip_plans: {
        Row: {
          claim_interval_hours: number
          code: string
          created_at: string
          demo_credit_price: number
          demo_daily_credit: number
          description: string
          duration_days: number
          features: NonNullable<Json>
          id: string
          is_active: boolean
          max_purchases_per_user: number
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          claim_interval_hours?: number
          code: string
          created_at?: string
          demo_credit_price: number
          demo_daily_credit?: number
          description?: string
          duration_days: number
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          max_purchases_per_user?: number
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          claim_interval_hours?: number
          code?: string
          created_at?: string
          demo_credit_price?: number
          demo_daily_credit?: number
          description?: string
          duration_days?: number
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          max_purchases_per_user?: number
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      vip_purchases: {
        Row: {
          charged_demo_credits: number
          created_at: string
          expires_at: string
          id: string
          idempotency_key: string
          plan_id: string
          starts_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          charged_demo_credits: number
          created_at?: string
          expires_at: string
          id?: string
          idempotency_key: string
          plan_id: string
          starts_at?: string
          status?: string
          user_id: string
        }
        Update: {
          charged_demo_credits?: number
          created_at?: string
          expires_at?: string
          id?: string
          idempotency_key?: string
          plan_id?: string
          starts_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vip_purchases_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "vip_plans"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_update_customer_status: {
        Args: {
          p_actor_user_id: string
          p_customer_user_id: string
          p_reason: string
          p_status: string
        }
        Returns: undefined
      }
      claim_demo_vip_daily: {
        Args: {
          p_idempotency_key: string
          p_purchase_id: string
          p_user_id: string
        }
        Returns: {
          claim_id: string
          claimed_at: string
          demo_credit_amount: number
          next_claim_at: string
          plan_code: string
          purchase_expires_at: string
          purchase_id: string
        }[]
      }
      claim_demo_welfare: {
        Args: {
          p_idempotency_key: string
          p_rule_code: string
          p_user_id: string
        }
        Returns: {
          claim_id: string
          claimed_at: string
          eligibility_days: number
          rule_code: string
        }[]
      }
      create_demo_request: {
        Args: {
          p_demo_credit_amount: number
          p_reference_note: string
          p_request_type: string
          p_user_id: string
        }
        Returns: {
          created_at: string
          request_id: string
          request_type: string
          status: string
        }[]
      }
      purchase_demo_vip_plan: {
        Args: {
          p_idempotency_key: string
          p_plan_id: string
          p_user_id: string
        }
        Returns: {
          expires_at: string
          plan_code: string
          purchase_id: string
          purchase_status: string
          starts_at: string
        }[]
      }
      review_demo_request: {
        Args: {
          p_actor_user_id: string
          p_decision: string
          p_reason: string
          p_request_id: string
        }
        Returns: {
          request_id: string
          request_type: string
          reviewed_at: string
          status: string
        }[]
      }
      set_user_role: {
        Args: { p_actor_user_id: string; p_role: string; p_user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

