export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// Nova interface para as configurações de notificação
export interface NotificationSettings {
  push_enabled: boolean;
  alerts: {
    upcoming_bills: boolean;
    inactivity_reminder: boolean;
  };
}

export type Database = {
  public: {
    Tables: {
      budgets: {
        Row: {
          created_at: string;
          expense_category_id: string;
          id: string;
          limit_amount: number;
          month: number;
          updated_at: string;
          user_id: string;
          year: number;
          alert_threshold: number;
        };
        Insert: {
          created_at?: string;
          expense_category_id: string;
          id?: string;
          limit_amount: number;
          month: number;
          updated_at?: string;
          user_id: string;
          year: number;
          alert_threshold?: number;
        };
        Update: {
          created_at?: string;
          expense_category_id?: string;
          id?: string;
          limit_amount?: number;
          month?: number;
          updated_at?: string;
          user_id?: string;
          year?: number;
          alert_threshold?: number;
        };
        Relationships: [
          {
            foreignKeyName: "budgets_expense_category_id_fkey";
            columns: ["expense_category_id"];
            isOneToOne: false;
            referencedRelation: "expense_categories";
            referencedColumns: ["id"];
          }
        ];
      };
      expense_categories: {
        Row: {
          color: string | null;
          created_at: string | null;
          id: string;
          name: string;
          updated_at: string | null;
          user_id: string;
          is_credit_card: boolean;
          payment_day: number | null;
          closing_days: number | null;
        };
        Insert: {
          color?: string | null;
          created_at?: string | null;
          id?: string;
          name: string;
          updated_at?: string | null;
          user_id: string;
          is_credit_card?: boolean;
          payment_day?: number | null;
          closing_days?: number | null;
        };
        Update: {
          color?: string | null;
          created_at?: string | null;
          id?: string;
          name?: string;
          updated_at?: string | null;
          user_id?: string;
          is_credit_card?: boolean;
          payment_day?: number | null;
          closing_days?: number | null;
        };
        Relationships: [];
      };
      expense_types: {
        Row: {
          category_id: string;
          created_at: string | null;
          id: string;
          name: string;
          updated_at: string | null;
          user_id: string;
        };
        Insert: {
          category_id: string;
          created_at?: string | null;
          id?: string;
          name: string;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          category_id?: string;
          created_at?: string | null;
          id?: string;
          name?: string;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expense_types_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "expense_categories";
            referencedColumns: ["id"];
          }
        ];
      };
      income_categories: {
        Row: {
          created_at: string | null;
          id: string;
          name: string;
          updated_at: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string | null;
          id?: string;
          name: string;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          name?: string;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      people: {
        Row: {
          created_at: string | null;
          id: string;
          name: string;
          updated_at: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string | null;
          id?: string;
          name: string;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          name?: string;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string | null;
          full_name: string | null;
          id: string;
          updated_at: string | null;
          role: "user" | "admin";
          email: string | null;
          subscription_status:
            | "pending"
            | "trial"
            | "active"
            | "expired"
            | "blocked";
          access_expires_at: string | null;
          last_activity_at: string | null;
          notification_settings: Json;
          preferences_set: boolean;
          last_seen_announcement_at: string | null;
          plan_type: "trial" | "monthly" | "quarterly" | "yearly" | null;
        };
        Insert: {
          created_at?: string | null;
          full_name?: string | null;
          id: string;
          updated_at?: string | null;
          role?: "user" | "admin";
          email?: string | null;
          subscription_status?:
            | "pending"
            | "trial"
            | "active"
            | "expired"
            | "blocked";
          access_expires_at?: string | null;
          last_activity_at?: string | null;
          notification_settings?: Json;
          preferences_set?: boolean;
          last_seen_announcement_at?: string | null;
          plan_type?: "trial" | "monthly" | "quarterly" | "yearly" | null;
        };
        Update: {
          created_at?: string | null;
          full_name?: string | null;
          id?: string;
          updated_at?: string | null;
          role?: "user" | "admin";
          email?: string | null;
          subscription_status?:
            | "pending"
            | "trial"
            | "active"
            | "expired"
            | "blocked";
          access_expires_at?: string | null;
          last_activity_at?: string | null;
          notification_settings?: Json;
          preferences_set?: boolean;
          last_seen_announcement_at?: string | null;
          plan_type?: "trial" | "monthly" | "quarterly" | "yearly" | null;
        };
        Relationships: [];
      };
      system_announcements: {
        Row: {
          id: string;
          title: string;
          message: string;
          created_at: string;
          user_id: string | null;
        };
        Insert: {
          id?: string;
          title: string;
          message: string;
          created_at?: string;
          user_id?: string | null;
        };
        Update: {
          id?: string;
          title?: string;
          message?: string;
          created_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      scheduled_transactions: {
        Row: {
          amount: number;
          created_at: string;
          description: string | null;
          expense_category_id: string | null;
          expense_type_id: string | null;
          frequency: string;
          id: string;
          income_category_id: string | null;
          is_active: boolean;
          next_execution_date: string | null;
          occurrences: number | null;
          person_id: string | null;
          remaining_occurrences: number | null;
          start_date: string;
          type: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          description?: string | null;
          expense_category_id?: string | null;
          expense_type_id?: string | null;
          frequency: string;
          id?: string;
          income_category_id?: string | null;
          is_active?: boolean;
          next_execution_date?: string | null;
          occurrences?: number | null;
          person_id?: string | null;
          remaining_occurrences?: number | null;
          start_date: string;
          type: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          description?: string | null;
          expense_category_id?: string | null;
          expense_type_id?: string | null;
          frequency?: string;
          id?: string;
          income_category_id?: string | null;
          is_active?: boolean;
          next_execution_date?: string | null;
          occurrences?: number | null;
          person_id?: string | null;
          remaining_occurrences?: number | null;
          start_date?: string;
          type?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scheduled_transactions_expense_category_id_fkey";
            columns: ["expense_category_id"];
            isOneToOne: false;
            referencedRelation: "expense_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scheduled_transactions_expense_type_id_fkey";
            columns: ["expense_type_id"];
            isOneToOne: false;
            referencedRelation: "expense_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scheduled_transactions_income_category_id_fkey";
            columns: ["income_category_id"];
            isOneToOne: false;
            referencedRelation: "income_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scheduled_transactions_person_id_fkey";
            columns: ["person_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          }
        ];
      };
      transactions: {
        Row: {
          amount: number;
          created_at: string | null;
          date: string;
          description: string | null;
          expected_amount: number | null;
          expense_category_id: string | null;
          expense_type_id: string | null;
          id: string;
          income_category_id: string | null;
          interest_amount: number | null;
          paid_amount: number | null;
          payment_status: string | null;
          person_id: string | null;
          scheduled_date: string | null;
          scheduled_transaction_id: string | null;
          type: string;
          updated_at: string | null;
          user_id: string;
          is_credit_card: boolean;
          transaction_group_id: string | null;
          installment_number: number | null;
          total_installments: number | null;
        };
        Insert: {
          amount: number;
          created_at?: string | null;
          date: string;
          description?: string | null;
          expected_amount?: number | null;
          expense_category_id?: string | null;
          expense_type_id?: string | null;
          id?: string;
          income_category_id?: string | null;
          interest_amount?: number | null;
          paid_amount?: number | null;
          payment_status?: string | null;
          person_id?: string | null;
          scheduled_date?: string | null;
          scheduled_transaction_id?: string | null;
          type: string;
          updated_at?: string | null;
          user_id: string;
          is_credit_card?: boolean;
          transaction_group_id?: string | null;
          installment_number?: number | null;
          total_installments?: number | null;
        };
        Update: {
          amount?: number;
          created_at?: string | null;
          date?: string;
          description?: string | null;
          expected_amount?: number | null;
          expense_category_id?: string | null;
          expense_type_id?: string | null;
          id?: string;
          income_category_id?: string | null;
          interest_amount?: number | null;
          paid_amount?: number | null;
          payment_status?: string | null;
          person_id?: string | null;
          scheduled_date?: string | null;
          scheduled_transaction_id?: string | null;
          type?: string;
          updated_at?: string | null;
          user_id?: string;
          is_credit_card?: boolean;
          transaction_group_id?: string | null;
          installment_number?: number | null;
          total_installments?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_expense_category_id_fkey";
            columns: ["expense_category_id"];
            isOneToOne: false;
            referencedRelation: "expense_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_expense_type_id_fkey";
            columns: ["expense_type_id"];
            isOneToOne: false;
            referencedRelation: "expense_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_income_category_id_fkey";
            columns: ["income_category_id"];
            isOneToOne: false;
            referencedRelation: "income_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_person_id_fkey";
            columns: ["person_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_scheduled_transaction_id_fkey";
            columns: ["scheduled_transaction_id"];
            isOneToOne: false;
            referencedRelation: "scheduled_transactions";
            referencedColumns: ["id"];
          }
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      delete_inactive_users: {
        Args: Record<string, never>;
        Returns: void;
      };
      start_free_trial: {
        Args: Record<string, never>;
        Returns: void;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};