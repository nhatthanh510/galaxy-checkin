export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      app_secret: {
        Row: {
          key: string;
          value: string;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          value: string;
        };
        Update: {
          key?: string;
          value?: string;
        };
        Relationships: [];
      };
      app_settings: {
        Row: {
          birthday_days_after: number;
          birthday_days_before: number;
          birthday_percent_new: number;
          birthday_percent_regular: number;
          birthday_percent_vip: number;
          id: boolean;
          tier_regular_min_visits: number;
          tier_vip_min_visits: number;
          tier_window_months: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          birthday_days_after?: number;
          birthday_days_before?: number;
          birthday_percent_new?: number;
          birthday_percent_regular?: number;
          birthday_percent_vip?: number;
          id?: boolean;
          tier_regular_min_visits?: number;
          tier_vip_min_visits?: number;
          tier_window_months?: number;
          updated_at?: string;
        };
        Update: {
          birthday_days_after?: number;
          birthday_days_before?: number;
          birthday_percent_new?: number;
          birthday_percent_regular?: number;
          birthday_percent_vip?: number;
          id?: boolean;
          tier_regular_min_visits?: number;
          tier_vip_min_visits?: number;
          tier_window_months?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      branch: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          name: string;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          id?: string;
          name: string;
          slug: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          name?: string;
          slug?: string;
        };
        Relationships: [];
      };
      checkin: {
        Row: {
          branch_id: string | null;
          created_at: string;
          customer_id: string;
          id: string;
          status: Database["public"]["Enums"]["checkin_status"];
          technician_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          created_at?: string;
          customer_id: string;
          id?: string;
          status?: Database["public"]["Enums"]["checkin_status"];
          technician_id?: string | null;
        };
        Update: {
          branch_id?: string | null;
          created_at?: string;
          customer_id?: string;
          id?: string;
          status?: Database["public"]["Enums"]["checkin_status"];
          technician_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "checkin_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branch";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkin_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customer";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkin_technician_id_fkey";
            columns: ["technician_id"];
            isOneToOne: false;
            referencedRelation: "technician";
            referencedColumns: ["id"];
          },
        ];
      };
      checkin_service: {
        Row: {
          checkin_id: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          checkin_id: string;
          service_id: string;
        };
        Update: {
          checkin_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "checkin_service_checkin_id_fkey";
            columns: ["checkin_id"];
            isOneToOne: false;
            referencedRelation: "checkin";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkin_service_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "service";
            referencedColumns: ["id"];
          },
        ];
      };
      customer: {
        Row: {
          birthday: string | null;
          birthday_redeemed_year: number | null;
          birthday_sms_year: number | null;
          created_at: string;
          id: string;
          last_visit_at: string | null;
          last_visit_branch_id: string | null;
          lifetime_points: number;
          marketing_consent: boolean;
          name: string;
          notes: string | null;
          phone: string;
          points_balance: number;
          tier: string;
          tier_locked: boolean;
          visit_count: number;
        };
        ComputedFields: never;
        Insert: {
          birthday?: string | null;
          birthday_redeemed_year?: number | null;
          birthday_sms_year?: number | null;
          created_at?: string;
          id?: string;
          last_visit_at?: string | null;
          last_visit_branch_id?: string | null;
          lifetime_points?: number;
          marketing_consent?: boolean;
          name: string;
          notes?: string | null;
          phone: string;
          points_balance?: number;
          tier?: string;
          tier_locked?: boolean;
          visit_count?: number;
        };
        Update: {
          birthday?: string | null;
          birthday_redeemed_year?: number | null;
          birthday_sms_year?: number | null;
          created_at?: string;
          id?: string;
          last_visit_at?: string | null;
          last_visit_branch_id?: string | null;
          lifetime_points?: number;
          marketing_consent?: boolean;
          name?: string;
          notes?: string | null;
          phone?: string;
          points_balance?: number;
          tier?: string;
          tier_locked?: boolean;
          visit_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "customer_last_visit_branch_id_fkey";
            columns: ["last_visit_branch_id"];
            isOneToOne: false;
            referencedRelation: "branch";
            referencedColumns: ["id"];
          },
        ];
      };
      loyalty_program: {
        Row: {
          active: boolean;
          date_anchor:
            Database["public"]["Enums"]["promotion_date_anchor"] | null;
          description: string;
          id: string;
          name: string;
          points_per_reward: number;
          reward_amount: number;
          reward_type: Database["public"]["Enums"]["reward_type"];
          reward_value: number;
          trigger_type: Database["public"]["Enums"]["promotion_trigger"];
          window_after_days: number;
          window_before_days: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          date_anchor?:
            Database["public"]["Enums"]["promotion_date_anchor"] | null;
          description: string;
          id?: string;
          name: string;
          points_per_reward: number;
          reward_amount?: number;
          reward_type?: Database["public"]["Enums"]["reward_type"];
          reward_value?: number;
          trigger_type?: Database["public"]["Enums"]["promotion_trigger"];
          window_after_days?: number;
          window_before_days?: number;
        };
        Update: {
          active?: boolean;
          date_anchor?:
            Database["public"]["Enums"]["promotion_date_anchor"] | null;
          description?: string;
          id?: string;
          name?: string;
          points_per_reward?: number;
          reward_amount?: number;
          reward_type?: Database["public"]["Enums"]["reward_type"];
          reward_value?: number;
          trigger_type?: Database["public"]["Enums"]["promotion_trigger"];
          window_after_days?: number;
          window_before_days?: number;
        };
        Relationships: [];
      };
      loyalty_transaction: {
        Row: {
          amount: number;
          checkin_id: string | null;
          created_at: string;
          customer_id: string;
          id: string;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          checkin_id?: string | null;
          created_at?: string;
          customer_id: string;
          id?: string;
          reason: string;
        };
        Update: {
          amount?: number;
          checkin_id?: string | null;
          created_at?: string;
          customer_id?: string;
          id?: string;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "loyalty_transaction_checkin_id_fkey";
            columns: ["checkin_id"];
            isOneToOne: false;
            referencedRelation: "checkin";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loyalty_transaction_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customer";
            referencedColumns: ["id"];
          },
        ];
      };
      notification: {
        Row: {
          channel: Database["public"]["Enums"]["notification_channel"];
          checkin_id: string | null;
          created_at: string;
          customer_id: string | null;
          id: string;
          kind: Database["public"]["Enums"]["notification_kind"];
          payload: NonNullable<Json>;
          status: Database["public"]["Enums"]["notification_status"];
          template: string;
          template_id: string | null;
          to_address: string;
        };
        ComputedFields: never;
        Insert: {
          channel: Database["public"]["Enums"]["notification_channel"];
          checkin_id?: string | null;
          created_at?: string;
          customer_id?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["notification_kind"];
          payload?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["notification_status"];
          template: string;
          template_id?: string | null;
          to_address: string;
        };
        Update: {
          channel?: Database["public"]["Enums"]["notification_channel"];
          checkin_id?: string | null;
          created_at?: string;
          customer_id?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["notification_kind"];
          payload?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["notification_status"];
          template?: string;
          template_id?: string | null;
          to_address?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_checkin_id_fkey";
            columns: ["checkin_id"];
            isOneToOne: false;
            referencedRelation: "checkin";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customer";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "sms_template";
            referencedColumns: ["id"];
          },
        ];
      };
      payment: {
        Row: {
          amount_cents: number;
          branch_id: string | null;
          checkin_id: string | null;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          id: string;
          method: string;
          note: string | null;
          paid_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          branch_id?: string | null;
          checkin_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          id?: string;
          method: string;
          note?: string | null;
          paid_at?: string;
        };
        Update: {
          amount_cents?: number;
          branch_id?: string | null;
          checkin_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          id?: string;
          method?: string;
          note?: string | null;
          paid_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branch";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_checkin_id_fkey";
            columns: ["checkin_id"];
            isOneToOne: false;
            referencedRelation: "checkin";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customer";
            referencedColumns: ["id"];
          },
        ];
      };
      profile: {
        Row: {
          created_at: string;
          email: string | null;
          id: string;
          role: Database["public"]["Enums"]["user_role"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          id: string;
          role?: Database["public"]["Enums"]["user_role"];
        };
        Update: {
          created_at?: string;
          email?: string | null;
          id?: string;
          role?: Database["public"]["Enums"]["user_role"];
        };
        Relationships: [];
      };
      reward_refund: {
        Row: {
          amount_cents: number;
          branch_id: string | null;
          checkin_id: string | null;
          claimed_year: number | null;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          id: string;
          label: string;
          loyalty_transaction_id: string | null;
          method: string;
          paid_at: string;
          points_spent: number;
          previous_claimed_year: number | null;
          program_id: string | null;
          undone_at: string | null;
          undone_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          branch_id?: string | null;
          checkin_id?: string | null;
          claimed_year?: number | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          id?: string;
          label: string;
          loyalty_transaction_id?: string | null;
          method: string;
          paid_at: string;
          points_spent?: number;
          previous_claimed_year?: number | null;
          program_id?: string | null;
          undone_at?: string | null;
          undone_by?: string | null;
        };
        Update: {
          amount_cents?: number;
          branch_id?: string | null;
          checkin_id?: string | null;
          claimed_year?: number | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          id?: string;
          label?: string;
          loyalty_transaction_id?: string | null;
          method?: string;
          paid_at?: string;
          points_spent?: number;
          previous_claimed_year?: number | null;
          program_id?: string | null;
          undone_at?: string | null;
          undone_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reward_refund_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branch";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_refund_checkin_id_fkey";
            columns: ["checkin_id"];
            isOneToOne: false;
            referencedRelation: "checkin";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_refund_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profile";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_refund_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customer";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_refund_loyalty_transaction_id_fkey";
            columns: ["loyalty_transaction_id"];
            isOneToOne: false;
            referencedRelation: "loyalty_transaction";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_refund_program_id_fkey";
            columns: ["program_id"];
            isOneToOne: false;
            referencedRelation: "loyalty_program";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_refund_undone_by_fkey";
            columns: ["undone_by"];
            isOneToOne: false;
            referencedRelation: "profile";
            referencedColumns: ["id"];
          },
        ];
      };
      service: {
        Row: {
          active: boolean;
          category: string;
          duration_minutes: number;
          group_id: string | null;
          id: string;
          name: string;
          price: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          category: string;
          duration_minutes?: number;
          group_id?: string | null;
          id?: string;
          name: string;
          price?: number;
        };
        Update: {
          active?: boolean;
          category?: string;
          duration_minutes?: number;
          group_id?: string | null;
          id?: string;
          name?: string;
          price?: number;
        };
        Relationships: [
          {
            foreignKeyName: "service_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "service_group";
            referencedColumns: ["id"];
          },
        ];
      };
      service_group: {
        Row: {
          active: boolean;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          id?: string;
          name: string;
        };
        Update: {
          active?: boolean;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      sms_template: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["notification_kind"];
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["notification_kind"];
          name: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["notification_kind"];
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      technician: {
        Row: {
          active: boolean;
          id: string;
          name: string;
          photo_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          id?: string;
          name: string;
          photo_url?: string | null;
        };
        Update: {
          active?: boolean;
          id?: string;
          name?: string;
          photo_url?: string | null;
        };
        Relationships: [];
      };
      tier_change: {
        Row: {
          created_at: string;
          customer_id: string;
          from_tier: string;
          id: string;
          source: string;
          to_tier: string;
          visits_in_window: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          customer_id: string;
          from_tier: string;
          id?: string;
          source: string;
          to_tier: string;
          visits_in_window?: number | null;
        };
        Update: {
          created_at?: string;
          customer_id?: string;
          from_tier?: string;
          id?: string;
          source?: string;
          to_tier?: string;
          visits_in_window?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "tier_change_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customer";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_apply_tier_review: { Args: { p_ids: string[] }; Returns: number };
      admin_preview_tier_review: {
        Args: Record<PropertyKey, never>;
        Returns: {
          customer_id: string;
          from_tier: string;
          last_visit_at: string;
          name: string;
          phone: string;
          to_tier: string;
          visits_in_window: number;
        }[];
      };
      admin_refund_reward: {
        Args: {
          p_checkin_id: string;
          p_day_end: string;
          p_day_start: string;
          p_method: string;
          p_program_id: string;
        };
        Returns: {
          amount_cents: number;
          branch_id: string | null;
          checkin_id: string | null;
          claimed_year: number | null;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          id: string;
          label: string;
          loyalty_transaction_id: string | null;
          method: string;
          paid_at: string;
          points_spent: number;
          previous_claimed_year: number | null;
          program_id: string | null;
          undone_at: string | null;
          undone_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "reward_refund";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_set_tier: {
        Args: { p_customer_id: string; p_locked: boolean; p_tier: string };
        Returns: {
          birthday: string | null;
          birthday_redeemed_year: number | null;
          birthday_sms_year: number | null;
          created_at: string;
          id: string;
          last_visit_at: string | null;
          last_visit_branch_id: string | null;
          lifetime_points: number;
          marketing_consent: boolean;
          name: string;
          notes: string | null;
          phone: string;
          points_balance: number;
          tier: string;
          tier_locked: boolean;
          visit_count: number;
        };
        SetofOptions: {
          from: "*";
          to: "customer";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_undo_reward_refund: {
        Args: { p_refund_id: string };
        Returns: {
          amount_cents: number;
          branch_id: string | null;
          checkin_id: string | null;
          claimed_year: number | null;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          id: string;
          label: string;
          loyalty_transaction_id: string | null;
          method: string;
          paid_at: string;
          points_spent: number;
          previous_claimed_year: number | null;
          program_id: string | null;
          undone_at: string | null;
          undone_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "reward_refund";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_update_customer: {
        Args: {
          p_birthday?: string;
          p_customer_id: string;
          p_lifetime_points?: number;
          p_name: string;
          p_notes?: string;
          p_points_balance: number;
        };
        Returns: {
          birthday: string | null;
          birthday_redeemed_year: number | null;
          birthday_sms_year: number | null;
          created_at: string;
          id: string;
          last_visit_at: string | null;
          last_visit_branch_id: string | null;
          lifetime_points: number;
          marketing_consent: boolean;
          name: string;
          notes: string | null;
          phone: string;
          points_balance: number;
          tier: string;
          tier_locked: boolean;
          visit_count: number;
        };
        SetofOptions: {
          from: "*";
          to: "customer";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      claim_birthday: { Args: { p_customer_id: string }; Returns: number };
      create_checkin: {
        Args: {
          p_award_point?: boolean;
          p_birthday?: string;
          p_branch_id?: string;
          p_consent?: boolean;
          p_day_start?: string;
          p_name: string;
          p_phone: string;
          p_service_ids?: string[];
          p_technician_id?: string;
        };
        Returns: {
          checkin_id: string;
          customer_id: string;
          customer_name: string;
          lifetime_points: number;
          points_balance: number;
          tier: string;
          visit_count: number;
        }[];
      };
      customer_checked_in_today: {
        Args: { p_customer_id: string; p_day_start: string };
        Returns: boolean;
      };
      customer_today_status: {
        Args: { p_customer_id: string; p_day_start: string };
        Returns: {
          checked_in_at: string;
          reward_used_today: boolean;
        }[];
      };
      import_customers: { Args: { p_rows: Json }; Returns: number };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean };
      lookup_customer_by_phone: {
        Args: { p_phone: string };
        Returns: {
          birthday: string | null;
          birthday_redeemed_year: number | null;
          birthday_sms_year: number | null;
          created_at: string;
          id: string;
          last_visit_at: string | null;
          last_visit_branch_id: string | null;
          lifetime_points: number;
          marketing_consent: boolean;
          name: string;
          notes: string | null;
          phone: string;
          points_balance: number;
          tier: string;
          tier_locked: boolean;
          visit_count: number;
        }[];
        SetofOptions: {
          from: "*";
          to: "customer";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      next_tier: {
        Args: {
          p_current: string;
          p_lifetime: number;
          p_n: number;
          p_reg_min: number;
          p_vip_min: number;
        };
        Returns: string;
      };
      queue_notification: {
        Args: {
          p_channel: Database["public"]["Enums"]["notification_channel"];
          p_checkin_id: string;
          p_customer_id: string;
          p_payload?: Json;
          p_template: string;
          p_to_address: string;
        };
        Returns: string;
      };
      recompute_customer_tier: {
        Args: { p_customer_id: string };
        Returns: undefined;
      };
      record_checkin_payments: {
        Args: { p_checkin_id: string; p_payments: Json };
        Returns: number;
      };
      redeem_points: {
        Args: { p_customer_id: string; p_program_id?: string };
        Returns: {
          points_balance: number;
          redeemed_points: number;
          reward_type: Database["public"]["Enums"]["reward_type"];
          reward_value: number;
        }[];
      };
      run_birthday_sms: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      run_tier_review: { Args: Record<PropertyKey, never>; Returns: number };
      tier_from_lifetime_points: {
        Args: { p_lifetime: number };
        Returns: string;
      };
      tier_from_rank: { Args: { p_rank: number }; Returns: string };
      tier_rank: { Args: { p_tier: string }; Returns: number };
    };
    Enums: {
      checkin_status: "waiting" | "in_service" | "completed" | "cancelled";
      notification_channel: "sms" | "email";
      notification_kind: "checkin" | "marketing" | "birthday";
      notification_status: "queued" | "sent" | "failed" | "stubbed";
      promotion_date_anchor: "birthday";
      promotion_trigger: "points" | "date_window" | "always";
      reward_type: "fixed" | "percent";
      user_role: "staff" | "admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      checkin_status: ["waiting", "in_service", "completed", "cancelled"],
      notification_channel: ["sms", "email"],
      notification_kind: ["checkin", "marketing", "birthday"],
      notification_status: ["queued", "sent", "failed", "stubbed"],
      promotion_date_anchor: ["birthday"],
      promotion_trigger: ["points", "date_window", "always"],
      reward_type: ["fixed", "percent"],
      user_role: ["staff", "admin"],
    },
  },
} as const;
