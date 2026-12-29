export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      blocks_reports: {
        Row: {
          created_at: string;
          handled_at: string | null;
          id: string;
          kind: string;
          note: string | null;
          reason: string | null;
          reporter_id: string | null;
          target_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          handled_at?: string | null;
          id?: string;
          kind: string;
          note?: string | null;
          reason?: string | null;
          reporter_id?: string | null;
          target_id: string;
        };
        Update: {
          created_at?: string;
          handled_at?: string | null;
          id?: string;
          kind?: string;
          note?: string | null;
          reason?: string | null;
          reporter_id?: string | null;
          target_id?: string;
        };
        Relationships: [];
      };
      challenge_members: {
        Row: {
          challenge_id: string;
          invited_at: string;
          joined_at: string | null;
          points: number;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id: string;
          invited_at?: string;
          joined_at?: string | null;
          points?: number;
          status: string;
          user_id: string;
        };
        Update: {
          challenge_id?: string;
          invited_at?: string;
          joined_at?: string | null;
          points?: number;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'challenge_members_challenge_id_fkey';
            columns: ['challenge_id'];
            isOneToOne: false;
            referencedRelation: 'challenges';
            referencedColumns: ['id'];
          },
        ];
      };
      challenges: {
        Row: {
          created_by: string | null;
          ends_at: string;
          id: string;
          starts_at: string;
          status: string;
          target_points: number;
        };
        ComputedFields: never;
        Insert: {
          created_by?: string | null;
          ends_at: string;
          id?: string;
          starts_at?: string;
          status?: string;
          target_points: number;
        };
        Update: {
          created_by?: string | null;
          ends_at?: string;
          id?: string;
          starts_at?: string;
          status?: string;
          target_points?: number;
        };
        Relationships: [];
      };
      course_enrollment: {
        Row: {
          active: boolean;
          added_at: string;
          course_id: string;
          current_lesson_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          added_at?: string;
          course_id: string;
          current_lesson_id: string;
          user_id: string;
        };
        Update: {
          active?: boolean;
          added_at?: string;
          course_id?: string;
          current_lesson_id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      daily_activity: {
        Row: {
          goal_met: boolean;
          goal_minutes: number;
          local_date: string;
          minutes: number;
          protected: boolean;
          sessions: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          goal_met?: boolean;
          goal_minutes: number;
          local_date: string;
          minutes?: number;
          protected?: boolean;
          sessions?: number;
          user_id: string;
        };
        Update: {
          goal_met?: boolean;
          goal_minutes?: number;
          local_date?: string;
          minutes?: number;
          protected?: boolean;
          sessions?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      friendships: {
        Row: {
          created_at: string;
          requested_by: string;
          responded_at: string | null;
          status: string;
          user_a: string;
          user_b: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          requested_by: string;
          responded_at?: string | null;
          status: string;
          user_a: string;
          user_b: string;
        };
        Update: {
          created_at?: string;
          requested_by?: string;
          responded_at?: string | null;
          status?: string;
          user_a?: string;
          user_b?: string;
        };
        Relationships: [];
      };
      invites: {
        Row: {
          created_at: string;
          expires_at: string;
          id: string;
          max_uses: number;
          revoked_at: string | null;
          token_hash: string;
          user_id: string;
          uses: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at: string;
          id?: string;
          max_uses?: number;
          revoked_at?: string | null;
          token_hash: string;
          user_id: string;
          uses?: number;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          max_uses?: number;
          revoked_at?: string | null;
          token_hash?: string;
          user_id?: string;
          uses?: number;
        };
        Relationships: [];
      };
      lesson_results: {
        Row: {
          client_result_id: string;
          course_id: string;
          exercise_count: number;
          finished_at: string;
          flags: string[];
          id: number;
          is_repeat: boolean;
          kind: string;
          lesson_id: string | null;
          local_date: string;
          minutes: number;
          mistakes: number;
          received_at: string;
          started_at: string;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_result_id: string;
          course_id: string;
          exercise_count: number;
          finished_at: string;
          flags?: string[];
          id?: never;
          is_repeat?: boolean;
          kind: string;
          lesson_id?: string | null;
          local_date: string;
          minutes: number;
          mistakes: number;
          received_at?: string;
          started_at: string;
          status: string;
          user_id: string;
        };
        Update: {
          client_result_id?: string;
          course_id?: string;
          exercise_count?: number;
          finished_at?: string;
          flags?: string[];
          id?: never;
          is_repeat?: boolean;
          kind?: string;
          lesson_id?: string | null;
          local_date?: string;
          minutes?: number;
          mistakes?: number;
          received_at?: string;
          started_at?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      lessons_catalog: {
        Row: {
          course_id: string;
          est_minutes: number;
          exercise_count: number;
          exercise_ids: string[];
          lesson_id: string;
          level: number;
          position: number;
          status: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          course_id: string;
          est_minutes: number;
          exercise_count: number;
          exercise_ids?: string[];
          lesson_id: string;
          level: number;
          position: number;
          status: string;
          version: number;
        };
        Update: {
          course_id?: string;
          est_minutes?: number;
          exercise_count?: number;
          exercise_ids?: string[];
          lesson_id?: string;
          level?: number;
          position?: number;
          status?: string;
          version?: number;
        };
        Relationships: [];
      };
      people_lessons: {
        Row: {
          lesson_id: string;
          person_id: string;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          lesson_id: string;
          person_id: string;
          position: number;
        };
        Update: {
          lesson_id?: string;
          person_id?: string;
          position?: number;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          age_confirmed_at: string | null;
          avatar_id: string | null;
          challenge_push_muted: boolean;
          consent_learning_data_at: string | null;
          created_at: string;
          daily_goal_minutes: number;
          show_supporter_badge: boolean;
          terms_accepted_at: string | null;
          terms_version: string | null;
          time_zone: string | null;
          time_zone_changed_at: string | null;
          ui_language: string | null;
          user_id: string;
          username: string | null;
          username_reset_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          age_confirmed_at?: string | null;
          avatar_id?: string | null;
          challenge_push_muted?: boolean;
          consent_learning_data_at?: string | null;
          created_at?: string;
          daily_goal_minutes?: number;
          show_supporter_badge?: boolean;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          time_zone?: string | null;
          time_zone_changed_at?: string | null;
          ui_language?: string | null;
          user_id: string;
          username?: string | null;
          username_reset_at?: string | null;
        };
        Update: {
          age_confirmed_at?: string | null;
          avatar_id?: string | null;
          challenge_push_muted?: boolean;
          consent_learning_data_at?: string | null;
          created_at?: string;
          daily_goal_minutes?: number;
          show_supporter_badge?: boolean;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          time_zone?: string | null;
          time_zone_changed_at?: string | null;
          ui_language?: string | null;
          user_id?: string;
          username?: string | null;
          username_reset_at?: string | null;
        };
        Relationships: [];
      };
      push_tickets: {
        Row: {
          created_at: string;
          ticket_id: string;
          token: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ticket_id: string;
          token: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          ticket_id?: string;
          token?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      push_tokens: {
        Row: {
          platform: string;
          token: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          platform: string;
          token: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          platform?: string;
          token?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      review_items: {
        Row: {
          course_id: string;
          deleted: boolean;
          due_date: string;
          exercise_id: string;
          last_reviewed_at: string;
          lesson_id: string;
          level: number;
          rev: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: string;
          deleted?: boolean;
          due_date: string;
          exercise_id: string;
          last_reviewed_at: string;
          lesson_id: string;
          level: number;
          rev: number;
          user_id: string;
        };
        Update: {
          course_id?: string;
          deleted?: boolean;
          due_date?: string;
          exercise_id?: string;
          last_reviewed_at?: string;
          lesson_id?: string;
          level?: number;
          rev?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      social_rate_events: {
        Row: {
          created_at: string;
          id: number;
          kind: string;
          target_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          kind: string;
          target_id?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          kind?: string;
          target_id?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      streaks: {
        Row: {
          computed_at: string;
          current: number;
          grace_days: number;
          last_goal_date: string | null;
          longest: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          computed_at?: string;
          current?: number;
          grace_days?: number;
          last_goal_date?: string | null;
          longest?: number;
          user_id: string;
        };
        Update: {
          computed_at?: string;
          current?: number;
          grace_days?: number;
          last_goal_date?: string | null;
          longest?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      support_lamps: {
        Row: {
          created_at: string;
          id: number;
          lamp_id: string | null;
          period_end: string;
          period_start: string;
          purchase_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          lamp_id?: string | null;
          period_end: string;
          period_start: string;
          purchase_id: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          lamp_id?: string | null;
          period_end?: string;
          period_start?: string;
          purchase_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'support_lamps_purchase_id_fkey';
            columns: ['purchase_id'];
            isOneToOne: false;
            referencedRelation: 'support_purchases';
            referencedColumns: ['id'];
          },
        ];
      };
      support_purchases: {
        Row: {
          created_at: string;
          id: number;
          is_test: boolean;
          kind: string;
          order_id: string | null;
          paid_until: string | null;
          plan_id: string | null;
          product_id: string;
          replaces_id: number | null;
          status: string;
          store: string;
          store_purchase_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          is_test: boolean;
          kind: string;
          order_id?: string | null;
          paid_until?: string | null;
          plan_id?: string | null;
          product_id: string;
          replaces_id?: number | null;
          status: string;
          store: string;
          store_purchase_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          is_test?: boolean;
          kind?: string;
          order_id?: string | null;
          paid_until?: string | null;
          plan_id?: string | null;
          product_id?: string;
          replaces_id?: number | null;
          status?: string;
          store?: string;
          store_purchase_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'support_purchases_replaces_id_fkey';
            columns: ['replaces_id'];
            isOneToOne: true;
            referencedRelation: 'support_purchases';
            referencedColumns: ['id'];
          },
        ];
      };
      time_zone_changes: {
        Row: {
          changed_at: string;
          from_tz: string | null;
          id: number;
          to_tz: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          changed_at?: string;
          from_tz?: string | null;
          id?: never;
          to_tz: string;
          user_id: string;
        };
        Update: {
          changed_at?: string;
          from_tz?: string | null;
          id?: never;
          to_tz?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_blocked_users: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_id: string;
          user_id: string;
          username: string;
        }[];
      };
      get_friend_requests: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_id: string;
          direction: string;
          user_id: string;
          username: string;
        }[];
      };
      get_friends: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active_course_ids: string[];
          avatar_id: string;
          current_streak: number;
          friend_id: string;
          supporter: boolean;
          username: string;
        }[];
      };
      get_support_status: {
        Args: Record<PropertyKey, never>;
        Returns: {
          badge_visible: boolean;
          is_cancelled: boolean;
          is_supporter: boolean;
          lamps: string[];
          paid_until: string;
          plan_id: string;
          store: string;
        }[];
      };
      is_active_supporter: { Args: { p_user: string }; Returns: boolean };
      shows_supporter_badge: { Args: { p_user: string }; Returns: boolean };
      support_counts_test_purchases: { Args: Record<PropertyKey, never>; Returns: boolean };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
