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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      activity_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          household_id: string
          id: number
          summary: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          household_id: string
          id?: never
          summary: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          household_id?: string
          id?: never
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_log_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          address: string | null
          all_day: boolean
          attendee_id: string | null
          bill_id: string | null
          category_id: string | null
          contact_company: string | null
          contact_name: string | null
          contact_phone: string | null
          cost: number | null
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          household_id: string
          id: string
          notes: string | null
          remind_minutes_before: number[]
          responsible_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          all_day?: boolean
          attendee_id?: string | null
          bill_id?: string | null
          category_id?: string | null
          contact_company?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          household_id: string
          id?: string
          notes?: string | null
          remind_minutes_before?: number[]
          responsible_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["appointment_status"]
          title: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          all_day?: boolean
          attendee_id?: string | null
          bill_id?: string | null
          category_id?: string | null
          contact_company?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          household_id?: string
          id?: string
          notes?: string | null
          remind_minutes_before?: number[]
          responsible_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["appointment_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_household_id_attendee_id_fkey"
            columns: ["household_id", "attendee_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["household_id", "user_id"]
          },
          {
            foreignKeyName: "appointments_household_id_bill_id_fkey"
            columns: ["household_id", "bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "appointments_household_id_bill_id_fkey"
            columns: ["household_id", "bill_id"]
            isOneToOne: false
            referencedRelation: "bills_with_status"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "appointments_household_id_category_id_fkey"
            columns: ["household_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "appointments_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_household_id_responsible_id_fkey"
            columns: ["household_id", "responsible_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["household_id", "user_id"]
          },
        ]
      }
      bill_payments: {
        Row: {
          amount: number
          bill_id: string
          confirmed_by: string | null
          created_at: string
          household_id: string
          id: string
          notes: string | null
          paid_on: string
          payment_method: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          bill_id: string
          confirmed_by?: string | null
          created_at?: string
          household_id: string
          id?: string
          notes?: string | null
          paid_on?: string
          payment_method?: string | null
        }
        Update: {
          amount?: number
          bill_id?: string
          confirmed_by?: string | null
          created_at?: string
          household_id?: string
          id?: string
          notes?: string | null
          paid_on?: string
          payment_method?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_payments_household_id_bill_id_fkey"
            columns: ["household_id", "bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "bill_payments_household_id_bill_id_fkey"
            columns: ["household_id", "bill_id"]
            isOneToOne: false
            referencedRelation: "bills_with_status"
            referencedColumns: ["household_id", "id"]
          },
        ]
      }
      bill_series: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          expected_amount: number | null
          first_due_date: string
          household_id: string
          id: string
          is_active: boolean
          notes: string | null
          payment_method: string | null
          provider: string
          recurrence: NonNullable<Json>
          responsible_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          expected_amount?: number | null
          first_due_date: string
          household_id: string
          id?: string
          is_active?: boolean
          notes?: string | null
          payment_method?: string | null
          provider: string
          recurrence: NonNullable<Json>
          responsible_id?: string | null
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          expected_amount?: number | null
          first_due_date?: string
          household_id?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          payment_method?: string | null
          provider?: string
          recurrence?: NonNullable<Json>
          responsible_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_series_household_id_category_id_fkey"
            columns: ["household_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "bill_series_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_series_household_id_responsible_id_fkey"
            columns: ["household_id", "responsible_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["household_id", "user_id"]
          },
        ]
      }
      bills: {
        Row: {
          amount: number
          category_id: string | null
          created_at: string
          created_by: string | null
          due_date: string
          household_id: string
          id: string
          is_estimate: boolean
          issue_date: string | null
          notes: string | null
          payment_method: string | null
          period_end: string | null
          period_start: string | null
          provider: string
          responsible_id: string | null
          series_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          due_date: string
          household_id: string
          id?: string
          is_estimate?: boolean
          issue_date?: string | null
          notes?: string | null
          payment_method?: string | null
          period_end?: string | null
          period_start?: string | null
          provider: string
          responsible_id?: string | null
          series_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string
          household_id?: string
          id?: string
          is_estimate?: boolean
          issue_date?: string | null
          notes?: string | null
          payment_method?: string | null
          period_end?: string | null
          period_start?: string | null
          provider?: string
          responsible_id?: string | null
          series_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bills_household_id_category_id_fkey"
            columns: ["household_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "bills_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_household_id_responsible_id_fkey"
            columns: ["household_id", "responsible_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["household_id", "user_id"]
          },
          {
            foreignKeyName: "bills_household_id_series_id_fkey"
            columns: ["household_id", "series_id"]
            isOneToOne: false
            referencedRelation: "bill_series"
            referencedColumns: ["household_id", "id"]
          },
        ]
      }
      categories: {
        Row: {
          color: string
          created_at: string
          household_id: string
          icon: string
          id: string
          is_system: boolean
          module: Database["public"]["Enums"]["category_module"]
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          household_id: string
          icon?: string
          id?: string
          is_system?: boolean
          module: Database["public"]["Enums"]["category_module"]
          name: string
          sort_order?: number
        }
        Update: {
          color?: string
          created_at?: string
          household_id?: string
          icon?: string
          id?: string
          is_system?: boolean
          module?: Database["public"]["Enums"]["category_module"]
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      chore_occurrences: {
        Row: {
          assignee_id: string | null
          chore_id: string
          completed_at: string | null
          completed_by: string | null
          completion_notes: string | null
          created_at: string
          household_id: string
          id: string
          is_manual_assignment: boolean
          missed_at: string | null
          original_at: string | null
          photo_document_id: string | null
          points_awarded: number
          reassigned_from: string | null
          scheduled_at: string
          status: Database["public"]["Enums"]["chore_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          chore_id: string
          completed_at?: string | null
          completed_by?: string | null
          completion_notes?: string | null
          created_at?: string
          household_id: string
          id?: string
          is_manual_assignment?: boolean
          missed_at?: string | null
          original_at?: string | null
          photo_document_id?: string | null
          points_awarded?: number
          reassigned_from?: string | null
          scheduled_at: string
          status?: Database["public"]["Enums"]["chore_status"]
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          chore_id?: string
          completed_at?: string | null
          completed_by?: string | null
          completion_notes?: string | null
          created_at?: string
          household_id?: string
          id?: string
          is_manual_assignment?: boolean
          missed_at?: string | null
          original_at?: string | null
          photo_document_id?: string | null
          points_awarded?: number
          reassigned_from?: string | null
          scheduled_at?: string
          status?: Database["public"]["Enums"]["chore_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chore_occurrences_household_id_assignee_id_fkey"
            columns: ["household_id", "assignee_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["household_id", "user_id"]
          },
          {
            foreignKeyName: "chore_occurrences_household_id_chore_id_fkey"
            columns: ["household_id", "chore_id"]
            isOneToOne: false
            referencedRelation: "chores"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "chore_occurrences_household_id_photo_document_id_fkey"
            columns: ["household_id", "photo_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["household_id", "id"]
          },
        ]
      }
      chore_rotation_members: {
        Row: {
          chore_id: string
          household_id: string
          position: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chore_id: string
          household_id: string
          position: number
          user_id: string
        }
        Update: {
          chore_id?: string
          household_id?: string
          position?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chore_rotation_members_household_id_chore_id_fkey"
            columns: ["household_id", "chore_id"]
            isOneToOne: false
            referencedRelation: "chores"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "chore_rotation_members_household_id_user_id_fkey"
            columns: ["household_id", "user_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["household_id", "user_id"]
          },
        ]
      }
      chores: {
        Row: {
          assign_mode: string
          category_id: string | null
          created_at: string
          created_by: string | null
          default_assignee_id: string | null
          description: string | null
          duration_minutes: number | null
          household_id: string
          icon: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          points: number
          priority: Database["public"]["Enums"]["priority_level"]
          recurrence: Json | null
          rotation_mode: Database["public"]["Enums"]["rotation_mode"]
          rotation_period: string
          starts_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assign_mode?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          default_assignee_id?: string | null
          description?: string | null
          duration_minutes?: number | null
          household_id: string
          icon?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          points?: number
          priority?: Database["public"]["Enums"]["priority_level"]
          recurrence?: Json | null
          rotation_mode?: Database["public"]["Enums"]["rotation_mode"]
          rotation_period?: string
          starts_at: string
          updated_at?: string
        }
        Update: {
          assign_mode?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          default_assignee_id?: string | null
          description?: string | null
          duration_minutes?: number | null
          household_id?: string
          icon?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          points?: number
          priority?: Database["public"]["Enums"]["priority_level"]
          recurrence?: Json | null
          rotation_mode?: Database["public"]["Enums"]["rotation_mode"]
          rotation_period?: string
          starts_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chores_household_id_category_id_fkey"
            columns: ["household_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "chores_household_id_default_assignee_id_fkey"
            columns: ["household_id", "default_assignee_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["household_id", "user_id"]
          },
          {
            foreignKeyName: "chores_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      document_links: {
        Row: {
          created_at: string
          document_id: string
          entity_id: string
          entity_type: string
          household_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id: string
          entity_id: string
          entity_type: string
          household_id: string
        }
        Update: {
          created_at?: string
          document_id?: string
          entity_id?: string
          entity_type?: string
          household_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_links_household_id_document_id_fkey"
            columns: ["household_id", "document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["household_id", "id"]
          },
        ]
      }
      documents: {
        Row: {
          category_id: string | null
          created_at: string
          description: string | null
          document_date: string | null
          expires_on: string | null
          extracted_data: Json | null
          extracted_text: string | null
          household_id: string
          id: string
          mime_type: string
          ocr_status: Database["public"]["Enums"]["ocr_status"]
          remind_days_before: number
          size_bytes: number
          storage_path: string
          tags: string[]
          title: string
          updated_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          document_date?: string | null
          expires_on?: string | null
          extracted_data?: Json | null
          extracted_text?: string | null
          household_id: string
          id?: string
          mime_type: string
          ocr_status?: Database["public"]["Enums"]["ocr_status"]
          remind_days_before?: number
          size_bytes: number
          storage_path: string
          tags?: string[]
          title: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          document_date?: string | null
          expires_on?: string | null
          extracted_data?: Json | null
          extracted_text?: string | null
          household_id?: string
          id?: string
          mime_type?: string
          ocr_status?: Database["public"]["Enums"]["ocr_status"]
          remind_days_before?: number
          size_bytes?: number
          storage_path?: string
          tags?: string[]
          title?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_household_id_category_id_fkey"
            columns: ["household_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "documents_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      household_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string | null
          expires_at: string
          household_id: string
          id: string
          invited_by: string | null
          revoked_at: string | null
          role: Database["public"]["Enums"]["household_role"]
          token_hash: string
          uses: number
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string | null
          expires_at?: string
          household_id: string
          id?: string
          invited_by?: string | null
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["household_role"]
          token_hash: string
          uses?: number
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string | null
          expires_at?: string
          household_id?: string
          id?: string
          invited_by?: string | null
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["household_role"]
          token_hash?: string
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "household_invites_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      household_members: {
        Row: {
          color: string
          household_id: string
          is_minor: boolean
          joined_at: string
          role: Database["public"]["Enums"]["household_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          household_id: string
          is_minor?: boolean
          joined_at?: string
          role?: Database["public"]["Enums"]["household_role"]
          user_id: string
        }
        Update: {
          color?: string
          household_id?: string
          is_minor?: boolean
          joined_at?: string
          role?: Database["public"]["Enums"]["household_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      households: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          id: string
          name: string
          settings: NonNullable<Json>
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          name: string
          settings?: NonNullable<Json>
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          name?: string
          settings?: NonNullable<Json>
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          dedupe_key: string | null
          email_sent_at: string | null
          entity_id: string | null
          entity_type: string | null
          household_id: string
          id: string
          push_sent_at: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          dedupe_key?: string | null
          email_sent_at?: string | null
          entity_id?: string | null
          entity_type?: string | null
          household_id: string
          id?: string
          push_sent_at?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          dedupe_key?: string | null
          email_sent_at?: string | null
          entity_id?: string | null
          entity_type?: string | null
          household_id?: string
          id?: string
          push_sent_at?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_household_id: string | null
          last_name: string
          locale: string
          theme: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          id: string
          last_household_id?: string | null
          last_name?: string
          locale?: string
          theme?: string
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          last_household_id?: string | null
          last_name?: string
          locale?: string
          theme?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_last_household_fk"
            columns: ["last_household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth_key: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth_key: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          auth_key?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      shopping_items: {
        Row: {
          added_by: string | null
          category_id: string | null
          checked_at: string | null
          checked_by: string | null
          created_at: string
          expected_price: number | null
          household_id: string
          id: string
          is_checked: boolean
          list_id: string
          name: string
          notes: string | null
          priority: Database["public"]["Enums"]["priority_level"]
          product_id: string | null
          quantity: number | null
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          category_id?: string | null
          checked_at?: string | null
          checked_by?: string | null
          created_at?: string
          expected_price?: number | null
          household_id: string
          id?: string
          is_checked?: boolean
          list_id: string
          name: string
          notes?: string | null
          priority?: Database["public"]["Enums"]["priority_level"]
          product_id?: string | null
          quantity?: number | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          added_by?: string | null
          category_id?: string | null
          checked_at?: string | null
          checked_by?: string | null
          created_at?: string
          expected_price?: number | null
          household_id?: string
          id?: string
          is_checked?: boolean
          list_id?: string
          name?: string
          notes?: string | null
          priority?: Database["public"]["Enums"]["priority_level"]
          product_id?: string | null
          quantity?: number | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_items_household_id_category_id_fkey"
            columns: ["household_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "shopping_items_household_id_list_id_fkey"
            columns: ["household_id", "list_id"]
            isOneToOne: false
            referencedRelation: "shopping_lists"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "shopping_items_household_id_product_id_fkey"
            columns: ["household_id", "product_id"]
            isOneToOne: false
            referencedRelation: "shopping_products"
            referencedColumns: ["household_id", "id"]
          },
        ]
      }
      shopping_lists: {
        Row: {
          created_at: string
          created_by: string | null
          household_id: string
          icon: string
          id: string
          is_archived: boolean
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          household_id: string
          icon?: string
          id?: string
          is_archived?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          household_id?: string
          icon?: string
          id?: string
          is_archived?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "shopping_lists_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_products: {
        Row: {
          category_id: string | null
          default_unit: string | null
          household_id: string
          id: string
          is_favorite: boolean
          last_price: number | null
          last_purchased_at: string | null
          name: string
          purchase_count: number
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          default_unit?: string | null
          household_id: string
          id?: string
          is_favorite?: boolean
          last_price?: number | null
          last_purchased_at?: string | null
          name: string
          purchase_count?: number
        }
        Update: {
          category_id?: string | null
          default_unit?: string | null
          household_id?: string
          id?: string
          is_favorite?: boolean
          last_price?: number | null
          last_purchased_at?: string | null
          name?: string
          purchase_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "shopping_products_household_id_category_id_fkey"
            columns: ["household_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "shopping_products_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_purchases: {
        Row: {
          household_id: string
          id: string
          list_id: string | null
          name: string
          price: number | null
          product_id: string | null
          purchased_at: string
          purchased_by: string | null
          quantity: number | null
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          household_id: string
          id?: string
          list_id?: string | null
          name: string
          price?: number | null
          product_id?: string | null
          purchased_at?: string
          purchased_by?: string | null
          quantity?: number | null
          unit?: string | null
        }
        Update: {
          household_id?: string
          id?: string
          list_id?: string | null
          name?: string
          price?: number | null
          product_id?: string | null
          purchased_at?: string
          purchased_by?: string | null
          quantity?: number | null
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shopping_purchases_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_template_items: {
        Row: {
          category_id: string | null
          household_id: string
          id: string
          name: string
          quantity: number | null
          template_id: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          household_id: string
          id?: string
          name: string
          quantity?: number | null
          template_id: string
          unit?: string | null
        }
        Update: {
          category_id?: string | null
          household_id?: string
          id?: string
          name?: string
          quantity?: number | null
          template_id?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shopping_template_items_household_id_category_id_fkey"
            columns: ["household_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "shopping_template_items_household_id_template_id_fkey"
            columns: ["household_id", "template_id"]
            isOneToOne: false
            referencedRelation: "shopping_templates"
            referencedColumns: ["household_id", "id"]
          },
        ]
      }
      shopping_templates: {
        Row: {
          created_at: string
          created_by: string | null
          household_id: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          household_id: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          household_id?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_templates_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assignee_id: string | null
          category_id: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          household_id: string
          id: string
          notes: string | null
          previous_task_id: string | null
          priority: Database["public"]["Enums"]["priority_level"]
          recurrence: Json | null
          remind_minutes_before: number | null
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          category_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          household_id: string
          id?: string
          notes?: string | null
          previous_task_id?: string | null
          priority?: Database["public"]["Enums"]["priority_level"]
          recurrence?: Json | null
          remind_minutes_before?: number | null
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          category_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          household_id?: string
          id?: string
          notes?: string | null
          previous_task_id?: string | null
          priority?: Database["public"]["Enums"]["priority_level"]
          recurrence?: Json | null
          remind_minutes_before?: number | null
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_household_id_assignee_id_fkey"
            columns: ["household_id", "assignee_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["household_id", "user_id"]
          },
          {
            foreignKeyName: "tasks_household_id_category_id_fkey"
            columns: ["household_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "tasks_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_previous_task_id_fkey"
            columns: ["previous_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          dashboard_layout: NonNullable<Json>
          household_id: string
          notification_prefs: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dashboard_layout?: NonNullable<Json>
          household_id: string
          notification_prefs?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          dashboard_layout?: NonNullable<Json>
          household_id?: string
          notification_prefs?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_preferences_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      waste_exceptions: {
        Row: {
          household_id: string
          id: string
          new_date: string | null
          note: string | null
          original_date: string
          schedule_id: string
        }
        ComputedFields: never
        Insert: {
          household_id: string
          id?: string
          new_date?: string | null
          note?: string | null
          original_date: string
          schedule_id: string
        }
        Update: {
          household_id?: string
          id?: string
          new_date?: string | null
          note?: string | null
          original_date?: string
          schedule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "waste_exceptions_household_id_schedule_id_fkey"
            columns: ["household_id", "schedule_id"]
            isOneToOne: false
            referencedRelation: "waste_schedules"
            referencedColumns: ["household_id", "id"]
          },
        ]
      }
      waste_schedules: {
        Row: {
          created_at: string
          created_by: string | null
          expose_from: string
          expose_until: string | null
          household_id: string
          id: string
          is_active: boolean
          notes: string | null
          recurrence: NonNullable<Json>
          responsible_id: string | null
          starts_on: string
          waste_type_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expose_from?: string
          expose_until?: string | null
          household_id: string
          id?: string
          is_active?: boolean
          notes?: string | null
          recurrence: NonNullable<Json>
          responsible_id?: string | null
          starts_on?: string
          waste_type_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expose_from?: string
          expose_until?: string | null
          household_id?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          recurrence?: NonNullable<Json>
          responsible_id?: string | null
          starts_on?: string
          waste_type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "waste_schedules_household_id_responsible_id_fkey"
            columns: ["household_id", "responsible_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["household_id", "user_id"]
          },
          {
            foreignKeyName: "waste_schedules_household_id_waste_type_id_fkey"
            columns: ["household_id", "waste_type_id"]
            isOneToOne: false
            referencedRelation: "waste_types"
            referencedColumns: ["household_id", "id"]
          },
        ]
      }
      waste_types: {
        Row: {
          color: string
          household_id: string
          icon: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          household_id: string
          icon?: string
          id?: string
          name: string
        }
        Update: {
          color?: string
          household_id?: string
          icon?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "waste_types_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      bills_with_status: {
        Row: {
          amount: number | null
          category_id: string | null
          created_at: string | null
          created_by: string | null
          due_date: string | null
          household_id: string | null
          id: string | null
          is_estimate: boolean | null
          issue_date: string | null
          last_paid_on: string | null
          notes: string | null
          paid_amount: number | null
          payment_method: string | null
          period_end: string | null
          period_start: string | null
          provider: string | null
          responsible_id: string | null
          series_id: string | null
          status: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "bills_household_id_category_id_fkey"
            columns: ["household_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["household_id", "id"]
          },
          {
            foreignKeyName: "bills_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_household_id_responsible_id_fkey"
            columns: ["household_id", "responsible_id"]
            isOneToOne: false
            referencedRelation: "household_members"
            referencedColumns: ["household_id", "user_id"]
          },
          {
            foreignKeyName: "bills_household_id_series_id_fkey"
            columns: ["household_id", "series_id"]
            isOneToOne: false
            referencedRelation: "bill_series"
            referencedColumns: ["household_id", "id"]
          },
        ]
      }
    }
    Functions: {
      accept_invite: { Args: { p_token: string }; Returns: string }
      apply_shopping_template: {
        Args: { p_list_id: string; p_template_id: string }
        Returns: number
      }
      archive_chore: { Args: { p_chore_id: string }; Returns: undefined }
      can_delete: { Args: { creator: string; hid: string }; Returns: boolean }
      can_see_money: { Args: { hid: string }; Returns: boolean }
      clear_checked_items: { Args: { p_list_id: string }; Returns: number }
      clear_future_chore_occurrences: {
        Args: { p_chore_id: string }
        Returns: undefined
      }
      create_household: {
        Args: { p_name: string; p_timezone?: string }
        Returns: string
      }
      create_invite: {
        Args: {
          p_email?: string
          p_household_id: string
          p_role?: Database["public"]["Enums"]["household_role"]
          p_valid_days?: number
        }
        Returns: {
          expires_at: string
          invite_id: string
          token: string
        }[]
      }
      f_unaccent: { Args: { "": string }; Returns: string }
      generate_bill_series: {
        Args: { p_series_id: string; p_until?: string }
        Returns: number
      }
      generate_chore_occurrences: {
        Args: { p_chore_id: string; p_until?: string }
        Returns: number
      }
      get_agenda: {
        Args: { p_from: string; p_household_id: string; p_to: string }
        Returns: {
          all_day: boolean
          category_id: string
          ends_at: string
          item_id: string
          kind: string
          meta: Json
          person_id: string
          starts_at: string
          status: string
          title: string
        }[]
      }
      get_agenda_full: {
        Args: { p_from: string; p_household_id: string; p_to: string }
        Returns: {
          all_day: boolean
          category_id: string
          ends_at: string
          item_id: string
          kind: string
          meta: Json
          person_id: string
          starts_at: string
          status: string
          title: string
        }[]
      }
      get_chore_stats: {
        Args: { p_from: string; p_household_id: string; p_to: string }
        Returns: Json
      }
      get_chore_streaks: { Args: { p_household_id: string }; Returns: Json }
      get_dashboard_summary: { Args: { p_household_id: string }; Returns: Json }
      get_dashboard_summary_full: {
        Args: { p_household_id: string }
        Returns: Json
      }
      get_expense_stats: {
        Args: { p_from: string; p_household_id: string; p_to: string }
        Returns: {
          category_id: string
          month: string
          paid: number
          registered: number
        }[]
      }
      get_invite_preview: {
        Args: { p_token: string }
        Returns: {
          expires_at: string
          household_name: string
          is_valid: boolean
          role: Database["public"]["Enums"]["household_role"]
        }[]
      }
      get_member_chore_stats: {
        Args: { p_from: string; p_household_id: string; p_to: string }
        Returns: {
          assigned: number
          done: number
          missed: number
          points: number
          skipped: number
          user_id: string
        }[]
      }
      global_search: {
        Args: { p_household_id: string; p_limit?: number; p_query: string }
        Returns: {
          item_id: string
          kind: string
          occurred_at: string
          subtitle: string
          title: string
        }[]
      }
      global_search_full: {
        Args: { p_household_id: string; p_limit?: number; p_query: string }
        Returns: {
          item_id: string
          kind: string
          occurred_at: string
          subtitle: string
          title: string
        }[]
      }
      has_permission: { Args: { hid: string; perm: string }; Returns: boolean }
      household_today: { Args: { hid: string }; Returns: string }
      is_admin: { Args: { hid: string }; Returns: boolean }
      is_member: { Args: { hid: string }; Returns: boolean }
      is_valid_recurrence: { Args: { r: Json }; Returns: boolean }
      job_generate_occurrences: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      job_generate_reminders: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      job_mark_missed_chores: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      log_activity: {
        Args: {
          p_action: string
          p_entity_id: string
          p_entity_type: string
          p_household_id: string
          p_summary: string
        }
        Returns: undefined
      }
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number }
      move_chore_occurrence: {
        Args: { p_day: string; p_id: string }
        Returns: string
      }
      my_role: {
        Args: { hid: string }
        Returns: Database["public"]["Enums"]["household_role"]
      }
      notify: {
        Args: {
          p_body: string
          p_dedupe_key?: string
          p_entity_id: string
          p_entity_type: string
          p_household_id: string
          p_title: string
          p_type: string
          p_user_id: string
        }
        Returns: undefined
      }
      recurrence_dates: {
        Args: { p_from: string; p_start: string; p_to: string; r: Json }
        Returns: string[]
      }
      recurrence_next_date: {
        Args: { p_after: string; p_start: string; r: Json }
        Returns: string
      }
      regenerate_chore: { Args: { p_chore_id: string }; Returns: number }
      save_chore: {
        Args: {
          p_assign_mode: string
          p_chore_id: string
          p_household_id: string
          p_icon: string
          p_name: string
          p_people: string[]
          p_points: number
          p_recurrence: Json
          p_rotation_mode: Database["public"]["Enums"]["rotation_mode"]
          p_rotation_period: string
          p_starts_at: string
        }
        Returns: string
      }
      search_norm: { Args: { "": string }; Returns: string }
      seed_household_defaults: { Args: { hid: string }; Returns: undefined }
      shares_household: { Args: { other: string }; Returns: boolean }
      storage_household_id: { Args: { object_name: string }; Returns: string }
    }
    Enums: {
      appointment_status:
        | "scheduled"
        | "to_confirm"
        | "confirmed"
        | "in_progress"
        | "completed"
        | "cancelled"
      category_module:
        | "chore"
        | "bill"
        | "appointment"
        | "shopping"
        | "task"
        | "document"
      chore_status: "todo" | "in_progress" | "done" | "skipped" | "reassigned"
      household_role: "admin" | "member"
      ocr_status: "none" | "pending" | "done" | "failed"
      priority_level: "low" | "medium" | "high" | "urgent"
      rotation_mode: "none" | "round_robin" | "balanced"
      task_status: "todo" | "in_progress" | "done" | "cancelled"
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
    Enums: {
      appointment_status: [
        "scheduled",
        "to_confirm",
        "confirmed",
        "in_progress",
        "completed",
        "cancelled",
      ],
      category_module: [
        "chore",
        "bill",
        "appointment",
        "shopping",
        "task",
        "document",
      ],
      chore_status: ["todo", "in_progress", "done", "skipped", "reassigned"],
      household_role: ["admin", "member"],
      ocr_status: ["none", "pending", "done", "failed"],
      priority_level: ["low", "medium", "high", "urgent"],
      rotation_mode: ["none", "round_robin", "balanced"],
      task_status: ["todo", "in_progress", "done", "cancelled"],
    },
  },
} as const
