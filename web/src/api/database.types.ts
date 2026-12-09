export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      actions: {
        Row: {
          at: string | null
          created_at: string
          date: string
          deleted_at: string | null
          external_id: string | null
          id: string
          import_batch_id: string | null
          kind: string
          source: string
          text: string
          updated_at: string
          user_id: string
        }
        Insert: {
          at?: string | null
          created_at?: string
          date: string
          deleted_at?: string | null
          external_id?: string | null
          id?: string
          import_batch_id?: string | null
          kind: string
          source?: string
          text: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          at?: string | null
          created_at?: string
          date?: string
          deleted_at?: string | null
          external_id?: string | null
          id?: string
          import_batch_id?: string | null
          kind?: string
          source?: string
          text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_audit: {
        Row: {
          client_id: string
          created_at: string
          duration_ms: number
          id: string
          quota_counted: boolean
          reason: string | null
          request_id: string | null
          response_bytes: number | null
          status: string
          tool: string
          user_id: string
        }
        Insert: {
          client_id: string
          created_at?: string
          duration_ms: number
          id?: string
          quota_counted?: boolean
          reason?: string | null
          request_id?: string | null
          response_bytes?: number | null
          status: string
          tool: string
          user_id?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          duration_ms?: number
          id?: string
          quota_counted?: boolean
          reason?: string | null
          request_id?: string | null
          response_bytes?: number | null
          status?: string
          tool?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_connections: {
        Row: {
          agent: string
          client_id: string
          created_at: string
          id: string
          mode: string
          note: string | null
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          agent: string
          client_id: string
          created_at?: string
          id?: string
          mode?: string
          note?: string | null
          revoked_at?: string | null
          user_id?: string
        }
        Update: {
          agent?: string
          client_id?: string
          created_at?: string
          id?: string
          mode?: string
          note?: string | null
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      days: {
        Row: {
          created_at: string
          date: string
          deleted_at: string | null
          efficiency: number | null
          energy: number | null
          external_id: string | null
          id: string
          import_batch_id: string | null
          mood: number | null
          notes: string | null
          source: string
          updated_at: string
          user_id: string
          wellbeing: number | null
          wellbeing_note: string | null
        }
        Insert: {
          created_at?: string
          date: string
          deleted_at?: string | null
          efficiency?: number | null
          energy?: number | null
          external_id?: string | null
          id?: string
          import_batch_id?: string | null
          mood?: number | null
          notes?: string | null
          source?: string
          updated_at?: string
          user_id?: string
          wellbeing?: number | null
          wellbeing_note?: string | null
        }
        Update: {
          created_at?: string
          date?: string
          deleted_at?: string | null
          efficiency?: number | null
          energy?: number | null
          external_id?: string | null
          id?: string
          import_batch_id?: string | null
          mood?: number | null
          notes?: string | null
          source?: string
          updated_at?: string
          user_id?: string
          wellbeing?: number | null
          wellbeing_note?: string | null
        }
        Relationships: []
      }
      game_claims: {
        Row: {
          created_at: string
          day: string
          key: string
          ratio: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          day: string
          key: string
          ratio?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          key?: string
          ratio?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      game_saves: {
        Row: {
          created_at: string
          schema_version: number
          state: Json
          status: Json | null
          updated_at: string
          user_id: string
          version: number
        }
        Insert: {
          created_at?: string
          schema_version: number
          state: Json
          status?: Json | null
          updated_at?: string
          user_id: string
          version: number
        }
        Update: {
          created_at?: string
          schema_version?: number
          state?: Json
          status?: Json | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: []
      }
      game_sessions: {
        Row: {
          created_at: string
          day: string
          difficulty: number
          duration_ms: number
          game: string
          id: string
          q: number
          rank: number | null
          user_id: string
        }
        Insert: {
          created_at?: string
          day: string
          difficulty: number
          duration_ms: number
          game: string
          id: string
          q: number
          rank?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          difficulty?: number
          duration_ms?: number
          game?: string
          id?: string
          q?: number
          rank?: number | null
          user_id?: string
        }
        Relationships: []
      }
      gym_bodyweight: {
        Row: {
          date: string
          kind: string
          reps: number
          user_id: string
        }
        Insert: {
          date: string
          kind: string
          reps: number
          user_id: string
        }
        Update: {
          date?: string
          kind?: string
          reps?: number
          user_id?: string
        }
        Relationships: []
      }
      gym_exercises: {
        Row: {
          archived_at: string | null
          id: string
          kind: string
          name: string
          sort_order: number
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          id: string
          kind: string
          name: string
          sort_order?: number
          user_id: string
        }
        Update: {
          archived_at?: string | null
          id?: string
          kind?: string
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      gym_sets: {
        Row: {
          date: string
          deleted_at: string | null
          exercise_id: string
          position: number
          reps: number
          user_id: string
        }
        Insert: {
          date: string
          deleted_at?: string | null
          exercise_id: string
          position: number
          reps: number
          user_id: string
        }
        Update: {
          date?: string
          deleted_at?: string | null
          exercise_id?: string
          position?: number
          reps?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gym_sets_user_id_date_exercise_id_fkey"
            columns: ["user_id", "date", "exercise_id"]
            isOneToOne: false
            referencedRelation: "gym_workout_exercises"
            referencedColumns: ["user_id", "date", "exercise_id"]
          },
        ]
      }
      gym_workout_exercises: {
        Row: {
          date: string
          deleted_at: string | null
          exercise_id: string
          kind: string
          user_id: string
          weight_kg: number | null
        }
        Insert: {
          date: string
          deleted_at?: string | null
          exercise_id: string
          kind: string
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          date?: string
          deleted_at?: string | null
          exercise_id?: string
          kind?: string
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "gym_workout_exercises_user_id_date_fkey"
            columns: ["user_id", "date"]
            isOneToOne: false
            referencedRelation: "gym_workouts"
            referencedColumns: ["user_id", "date"]
          },
          {
            foreignKeyName: "gym_workout_exercises_user_id_exercise_id_fkey"
            columns: ["user_id", "exercise_id"]
            isOneToOne: false
            referencedRelation: "gym_exercises"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "gym_workout_exercises_user_id_exercise_id_kind_fkey"
            columns: ["user_id", "exercise_id", "kind"]
            isOneToOne: false
            referencedRelation: "gym_exercises"
            referencedColumns: ["user_id", "id", "kind"]
          },
        ]
      }
      gym_workouts: {
        Row: {
          created_at: string
          date: string
          deleted_at: string | null
          updated_at: string
          user_id: string
          version: number
        }
        Insert: {
          created_at?: string
          date: string
          deleted_at?: string | null
          updated_at?: string
          user_id: string
          version: number
        }
        Update: {
          created_at?: string
          date?: string
          deleted_at?: string | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: []
      }
      money_accounts: {
        Row: {
          archived_at: string | null
          created_at: string
          deleted_at: string | null
          id: string
          kind: string
          name: string
          opening_balance: number
          sort_order: number
          updated_at: string
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind: string
          name: string
          opening_balance?: number
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          name?: string
          opening_balance?: number
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      money_categories: {
        Row: {
          archived_at: string | null
          created_at: string
          deleted_at: string | null
          direction: string
          id: string
          name: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          deleted_at?: string | null
          direction: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          deleted_at?: string | null
          direction?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      money_debts: {
        Row: {
          closed_at: string | null
          created_at: string
          deleted_at: string | null
          id: string
          initial_amount: number
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          closed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          initial_amount: number
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          initial_amount?: number
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      money_transactions: {
        Row: {
          account_id: string
          amount: number
          category_direction: string | null
          category_id: string | null
          created_at: string
          date: string
          debt_id: string | null
          deleted_at: string | null
          direction: string | null
          id: string
          kind: string
          note: string | null
          to_account_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id: string
          amount: number
          category_direction?: string | null
          category_id?: string | null
          created_at?: string
          date: string
          debt_id?: string | null
          deleted_at?: string | null
          direction?: string | null
          id?: string
          kind: string
          note?: string | null
          to_account_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          amount?: number
          category_direction?: string | null
          category_id?: string | null
          created_at?: string
          date?: string
          debt_id?: string | null
          deleted_at?: string | null
          direction?: string | null
          id?: string
          kind?: string
          note?: string | null
          to_account_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "money_transactions_user_id_account_id_fkey"
            columns: ["user_id", "account_id"]
            isOneToOne: false
            referencedRelation: "money_accounts"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "money_transactions_user_id_category_id_category_direction_fkey"
            columns: ["user_id", "category_id", "category_direction"]
            isOneToOne: false
            referencedRelation: "money_categories"
            referencedColumns: ["user_id", "id", "direction"]
          },
          {
            foreignKeyName: "money_transactions_user_id_debt_id_fkey"
            columns: ["user_id", "debt_id"]
            isOneToOne: false
            referencedRelation: "money_debts"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "money_transactions_user_id_to_account_id_fkey"
            columns: ["user_id", "to_account_id"]
            isOneToOne: false
            referencedRelation: "money_accounts"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      money_valuations: {
        Row: {
          account_id: string
          account_kind: string | null
          created_at: string
          date: string
          deleted_at: string | null
          id: string
          updated_at: string
          user_id: string
          value: number
        }
        Insert: {
          account_id: string
          account_kind?: string | null
          created_at?: string
          date: string
          deleted_at?: string | null
          id?: string
          updated_at?: string
          user_id: string
          value: number
        }
        Update: {
          account_id?: string
          account_kind?: string | null
          created_at?: string
          date?: string
          deleted_at?: string | null
          id?: string
          updated_at?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "money_valuations_user_id_account_id_account_kind_fkey"
            columns: ["user_id", "account_id", "account_kind"]
            isOneToOne: false
            referencedRelation: "money_accounts"
            referencedColumns: ["user_id", "id", "kind"]
          },
        ]
      }
      operation_receipts: {
        Row: {
          created_at: string
          id: string
          idempotency_key: string
          request_hash: string
          source: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          idempotency_key: string
          request_hash: string
          source?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          idempotency_key?: string
          request_hash?: string
          source?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          created_at: string
          day_boundary_hour: number
          id: string
          source: string
          target_bedtime: string
          target_wake: string
          target_weight: number
          timezone: string
          updated_at: string
          user_id: string
          weight_tracker_id: string | null
        }
        Insert: {
          created_at?: string
          day_boundary_hour?: number
          id?: string
          source?: string
          target_bedtime?: string
          target_wake?: string
          target_weight?: number
          timezone?: string
          updated_at?: string
          user_id?: string
          weight_tracker_id?: string | null
        }
        Update: {
          created_at?: string
          day_boundary_hour?: number
          id?: string
          source?: string
          target_bedtime?: string
          target_wake?: string
          target_weight?: number
          timezone?: string
          updated_at?: string
          user_id?: string
          weight_tracker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "settings_weight_tracker_owner_fk"
            columns: ["weight_tracker_id", "user_id"]
            isOneToOne: false
            referencedRelation: "trackers"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      sleep: {
        Row: {
          bed_at: string | null
          created_at: string
          date: string
          deleted_at: string | null
          external_id: string | null
          id: string
          import_batch_id: string | null
          is_main: boolean
          source: string
          tz: string
          updated_at: string
          user_id: string
          wake_at: string | null
        }
        Insert: {
          bed_at?: string | null
          created_at?: string
          date: string
          deleted_at?: string | null
          external_id?: string | null
          id?: string
          import_batch_id?: string | null
          is_main?: boolean
          source?: string
          tz: string
          updated_at?: string
          user_id?: string
          wake_at?: string | null
        }
        Update: {
          bed_at?: string | null
          created_at?: string
          date?: string
          deleted_at?: string | null
          external_id?: string | null
          id?: string
          import_batch_id?: string | null
          is_main?: boolean
          source?: string
          tz?: string
          updated_at?: string
          user_id?: string
          wake_at?: string | null
        }
        Relationships: []
      }
      tasks: {
        Row: {
          created_at: string
          date: string | null
          deleted_at: string | null
          done_at: string | null
          fact_min: number | null
          goal_id: string | null
          id: string
          is_main: boolean
          list: string
          plan_min: number | null
          sort_order: number
          source: string
          timer_started_at: string | null
          title: string
          updated_at: string
          user_id: string
          weight: number
        }
        Insert: {
          created_at?: string
          date?: string | null
          deleted_at?: string | null
          done_at?: string | null
          fact_min?: number | null
          goal_id?: string | null
          id?: string
          is_main?: boolean
          list?: string
          plan_min?: number | null
          sort_order?: number
          source?: string
          timer_started_at?: string | null
          title: string
          updated_at?: string
          user_id?: string
          weight?: number
        }
        Update: {
          created_at?: string
          date?: string | null
          deleted_at?: string | null
          done_at?: string | null
          fact_min?: number | null
          goal_id?: string | null
          id?: string
          is_main?: boolean
          list?: string
          plan_min?: number | null
          sort_order?: number
          source?: string
          timer_started_at?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          weight?: number
        }
        Relationships: []
      }
      tracker_entries: {
        Row: {
          created_at: string
          date: string
          deleted_at: string | null
          external_id: string | null
          id: string
          import_batch_id: string | null
          note: string | null
          source: string
          tracker_id: string
          updated_at: string
          user_id: string
          value_bool: boolean | null
          value_num: number | null
        }
        Insert: {
          created_at?: string
          date: string
          deleted_at?: string | null
          external_id?: string | null
          id?: string
          import_batch_id?: string | null
          note?: string | null
          source?: string
          tracker_id: string
          updated_at?: string
          user_id?: string
          value_bool?: boolean | null
          value_num?: number | null
        }
        Update: {
          created_at?: string
          date?: string
          deleted_at?: string | null
          external_id?: string | null
          id?: string
          import_batch_id?: string | null
          note?: string | null
          source?: string
          tracker_id?: string
          updated_at?: string
          user_id?: string
          value_bool?: boolean | null
          value_num?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tracker_entries_owner_fk"
            columns: ["tracker_id", "user_id"]
            isOneToOne: false
            referencedRelation: "trackers"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tracker_entries_tracker_id_fkey"
            columns: ["tracker_id"]
            isOneToOne: false
            referencedRelation: "trackers"
            referencedColumns: ["id"]
          },
        ]
      }
      trackers: {
        Row: {
          archived_at: string | null
          created_at: string
          default_view: string
          grp: string
          id: string
          impact: number
          interval_days: number | null
          kind: string
          name: string
          schedule_days: number[] | null
          schedule_type: string
          sort_order: number
          source: string
          starts_on: string
          time_of_day: string | null
          unit: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          default_view?: string
          grp: string
          id?: string
          impact?: number
          interval_days?: number | null
          kind: string
          name: string
          schedule_days?: number[] | null
          schedule_type?: string
          sort_order?: number
          source?: string
          starts_on?: string
          time_of_day?: string | null
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          default_view?: string
          grp?: string
          id?: string
          impact?: number
          interval_days?: number | null
          kind?: string
          name?: string
          schedule_days?: number[] | null
          schedule_type?: string
          sort_order?: number
          source?: string
          starts_on?: string
          time_of_day?: string | null
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ai_access_active: { Args: { p_mode?: string }; Returns: boolean }
      ai_audit_log: {
        Args: { p_duration_ms: number; p_status: string; p_tool: string }
        Returns: undefined
      }
      ai_connection_create: {
        Args: {
          p_agent: string
          p_client_id: string
          p_mode?: string
          p_note?: string
        }
        Returns: string
      }
      ai_connection_revoke: { Args: { p_id: string }; Returns: undefined }
      ai_get_day: {
        Args: { p_date: string; p_include_notes?: boolean }
        Returns: Json
      }
      ai_get_overview: { Args: { p_from: string; p_to: string }; Returns: Json }
      ai_get_sleep: { Args: { p_from: string; p_to: string }; Returns: Json }
      ai_get_trackers: { Args: { p_from: string; p_to: string }; Returns: Json }
      ai_get_weight: { Args: { p_from: string; p_to: string }; Returns: Json }
      discipline_score: { Args: { p_days: number }; Returns: Json }
      game_feed: { Args: never; Returns: Json }
      game_load: { Args: never; Returns: Json }
      game_profile: { Args: { p_days?: number }; Returns: Json }
      game_status: { Args: never; Returns: Json }
      game_write: {
        Args: { p_event_at: string; p_idempotency_key: string; p_payload: Json }
        Returns: Json
      }
      gym_bodyweight_day: { Args: { p_date: string }; Returns: Json }
      gym_bodyweight_history: {
        Args: {
          p_from?: string
          p_kind: string
          p_period: string
          p_to?: string
        }
        Returns: Json
      }
      gym_bodyweight_write: {
        Args: {
          p_date: string
          p_event_at: string
          p_idempotency_key: string
          p_kind: string
          p_payload: Json
        }
        Returns: Json
      }
      gym_overview_days: {
        Args: { p_from: string; p_to: string }
        Returns: {
          date: string
          exercises: number
          sets: number
        }[]
      }
      gym_progress: { Args: { p_exercise_id: string }; Returns: Json }
      gym_snapshot: { Args: { p_date?: string }; Returns: Json }
      gym_summary: { Args: { p_month?: string }; Returns: Json }
      gym_volume: { Args: { p_from: string; p_to: string }; Returns: Json }
      gym_write: {
        Args: {
          p_date: string
          p_event_at: string
          p_idempotency_key: string
          p_kind: string
          p_payload: Json
        }
        Returns: Json
      }
      import_history: { Args: { p_payload: Json }; Returns: Json }
      logical_date: {
        Args: { boundary_hour?: number; ts: string; tz: string }
        Returns: string
      }
      money_snapshot: { Args: { p_month?: string }; Returns: Json }
      money_write: {
        Args: {
          p_date: string
          p_event_at: string
          p_idempotency_key: string
          p_kind: string
          p_payload: Json
        }
        Returns: Json
      }
      overview_days: {
        Args: { p_from: string; p_to: string }
        Returns: {
          actions_bad: number
          actions_good: number
          bed_local: string
          date: string
          efficiency: number
          energy: number
          has_notes: boolean
          mood: number
          ring_pills: number
          ring_sleep: number
          ring_tasks: number
          ring_trackers: number
          sleep_minutes: number
          sleep_score: number
          wake_local: string
          wellbeing: number
        }[]
      }
      overview_sleep: { Args: { p_from: string; p_to: string }; Returns: Json }
      overview_stats: { Args: { p_from: string; p_to: string }; Returns: Json }
      ratings_compare: {
        Args: { p_date: string; p_period: string }
        Returns: {
          bedtime_minutes: number
          efficiency: number
          energy: number
          mood: number
          wellbeing: number
        }[]
      }
      request_client_id: { Args: never; Returns: string }
      shtab_clock: {
        Args: never
        Returns: {
          boundary: number
          local_now: string
          target_bedtime: string
          timezone: string
          today: string
          user_id: string
        }[]
      }
      shtab_scheduled: {
        Args: {
          p_date: string
          p_days: number[]
          p_starts: string
          p_type: string
        }
        Returns: boolean
      }
      shtab_tracker_due: {
        Args: { p_date: string; p_tracker: string }
        Returns: boolean
      }
      sleep_score: {
        Args: { p_bed: string; p_tz: string; p_wake: string }
        Returns: number
      }
      sleep_score_with_goals: {
        Args: {
          p_bed: string
          p_bed_goal: string
          p_tz: string
          p_wake: string
          p_wake_goal: string
        }
        Returns: number
      }
      today_rings: {
        Args: { p_date: string }
        Returns: {
          pills: number
          sleep: number
          tasks: number
          trackers: number
        }[]
      }
      today_snapshot: { Args: { p_date?: string }; Returns: Json }
      today_write: {
        Args: {
          p_date: string
          p_event_at: string
          p_idempotency_key: string
          p_kind: string
          p_payload: Json
        }
        Returns: Json
      }
      tracker_grid: {
        Args: { p_from: string; p_to: string; p_tracker: string }
        Returns: {
          date: string
          due: boolean
          note: string
          state: string
          value_bool: boolean
          value_num: number
        }[]
      }
      tracker_stats: {
        Args: { p_from: string; p_to: string }
        Returns: {
          best_streak: number
          current_streak: number
          done_days: number
          due_days: number
          grp: string
          id: string
          impact: number
          kind: string
          missed_days: number
          name: string
          unmarked_days: number
        }[]
      }
      tracker_write: { Args: { p_payload: Json }; Returns: Json }
      trackers_due: {
        Args: { p_date: string }
        Returns: {
          entry_id: string
          grp: string
          id: string
          impact: number
          is_available: boolean
          kind: string
          marked: boolean
          name: string
          note: string
          schedule_days: number[]
          schedule_type: string
          sort_order: number
          starts_on: string
          time_of_day: string
          unit: string
          unlock_at: string
          value_bool: boolean
          value_num: number
        }[]
      }
      weight_overview: { Args: { p_from: string; p_to: string }; Returns: Json }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

