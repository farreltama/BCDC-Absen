
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "adjustments": {
                  Row: {
                    "amount_delta": number,"created_at": string,"created_by": string,"effective_month": string,"id": string,"package_id": string | null,"reason": string,"referenced_month": string,"target_id": string | null,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_delta": number,"created_at"?: string,"created_by": string,"effective_month": string,"id": string,"package_id"?: string | null,"reason": string,"referenced_month": string,"target_id"?: string | null,"target_type": string
                  }
                  Update: {
                    "amount_delta"?: number,"created_at"?: string,"created_by"?: string,"effective_month"?: string,"id"?: string,"package_id"?: string | null,"reason"?: string,"referenced_month"?: string,"target_id"?: string | null,"target_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "adjustments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adjustments_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "client_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adjustments_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adjustments_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "therapist_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "adjustments_referenced_month_fkey"
      columns: ["referenced_month"]
isOneToOne: false
      referencedRelation: "month_closings"
      referencedColumns: ["month"]
    }
                  ]
                },"client_schedules": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string,"id": string,"service_type_id": string,"start_time": string | null,"therapist_id": string | null,"updated_at": string,"updated_by": string,"valid_from": string,"valid_to": string | null,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"created_by"?: string,"id"?: string,"service_type_id": string,"start_time"?: string | null,"therapist_id"?: string | null,"updated_at"?: string,"updated_by"?: string,"valid_from": string,"valid_to"?: string | null,"weekday": number
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"created_by"?: string,"id"?: string,"service_type_id"?: string,"start_time"?: string | null,"therapist_id"?: string | null,"updated_at"?: string,"updated_by"?: string,"valid_from"?: string,"valid_to"?: string | null,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_schedules_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_schedules_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_schedules_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_schedules_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_schedules_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "therapist_service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_schedules_therapist_id_fkey"
      columns: ["therapist_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_schedules_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"parent_phone": string | null,"registered_on": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"parent_phone"?: string | null,"registered_on"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"parent_phone"?: string | null,"registered_on"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"clinic_settings": {
                  Row: {
                    "evaluation_interval_sessions": number | null,"id": boolean,"registration_fee": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "evaluation_interval_sessions"?: number | null,"id"?: boolean,"registration_fee"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "evaluation_interval_sessions"?: number | null,"id"?: boolean,"registration_fee"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinic_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"month_closings": {
                  Row: {
                    "closed_at": string,"closed_by": string,"month": string,"note": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string,"closed_by": string,"month": string,"note"?: string | null
                  }
                  Update: {
                    "closed_at"?: string,"closed_by"?: string,"month"?: string,"note"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "month_closings_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"payload": NonNullable<Json>,"read_at": string | null,"recipient_id": string,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"payload": NonNullable<Json>,"read_at"?: string | null,"recipient_id": string,"session_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"recipient_id"?: string,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "admin_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "therapist_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"package_billing": {
                  Row: {
                    "base_total": number,"billing_unit": string,"overtime_rate_per_minute": number | null,"package_id": string,"registration_fee": number,"tolerance_minutes": number,"unit_rate": number
                  }
                  ComputedFields: never
                  Insert: {
                    "base_total": number,"billing_unit": string,"overtime_rate_per_minute"?: number | null,"package_id": string,"registration_fee": number,"tolerance_minutes": number,"unit_rate": number
                  }
                  Update: {
                    "base_total"?: number,"billing_unit"?: string,"overtime_rate_per_minute"?: number | null,"package_id"?: string,"registration_fee"?: number,"tolerance_minutes"?: number,"unit_rate"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "package_billing_package_id_fkey"
      columns: ["package_id"]
isOneToOne: true
      referencedRelation: "client_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_billing_package_id_fkey"
      columns: ["package_id"]
isOneToOne: true
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_billing_package_id_fkey"
      columns: ["package_id"]
isOneToOne: true
      referencedRelation: "therapist_packages"
      referencedColumns: ["id"]
    }
                  ]
                },"package_payment_allocations": {
                  Row: {
                    "amount": number,"package_id": string,"payment_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"package_id": string,"payment_id": string
                  }
                  Update: {
                    "amount"?: number,"package_id"?: string,"payment_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "package_payment_allocations_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "client_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_payment_allocations_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_payment_allocations_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "therapist_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_payment_allocations_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "package_payments"
      referencedColumns: ["id"]
    }
                  ]
                },"package_payments": {
                  Row: {
                    "amount": number,"client_id": string,"created_at": string,"id": string,"method": string,"note": string | null,"received_on": string,"recorded_by": string,"updated_at": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"client_id": string,"created_at"?: string,"id": string,"method": string,"note"?: string | null,"received_on": string,"recorded_by": string,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"client_id"?: string,"created_at"?: string,"id"?: string,"method"?: string,"note"?: string | null,"received_on"?: string,"recorded_by"?: string,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "package_payments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_payments_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_payments_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"package_schedules": {
                  Row: {
                    "created_at": string,"created_by": string,"duration_minutes": number,"id": string,"moved_at": string | null,"moved_by": string | null,"moved_from_date": string | null,"package_id": string,"scheduled_date": string,"therapist_id": string,"updated_at": string,"updated_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string,"duration_minutes": number,"id"?: string,"moved_at"?: string | null,"moved_by"?: string | null,"moved_from_date"?: string | null,"package_id": string,"scheduled_date": string,"therapist_id": string,"updated_at"?: string,"updated_by"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"duration_minutes"?: number,"id"?: string,"moved_at"?: string | null,"moved_by"?: string | null,"moved_from_date"?: string | null,"package_id"?: string,"scheduled_date"?: string,"therapist_id"?: string,"updated_at"?: string,"updated_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "package_schedules_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_schedules_moved_by_fkey"
      columns: ["moved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_schedules_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "client_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_schedules_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_schedules_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "therapist_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_schedules_therapist_id_fkey"
      columns: ["therapist_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_schedules_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"packages": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string,"duration_minutes": number | null,"forfeited_sessions": number,"id": string,"quota": number,"service_type_id": string,"start_month": string,"status": string,"stopped_on": string | null,"updated_at": string,"updated_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"created_by"?: string,"duration_minutes"?: number | null,"forfeited_sessions"?: number,"id": string,"quota": number,"service_type_id": string,"start_month": string,"status"?: string,"stopped_on"?: string | null,"updated_at"?: string,"updated_by"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"created_by"?: string,"duration_minutes"?: number | null,"forfeited_sessions"?: number,"id"?: string,"quota"?: number,"service_type_id"?: string,"start_month"?: string,"status"?: string,"stopped_on"?: string | null,"updated_at"?: string,"updated_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "packages_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "therapist_service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"billing_month": string,"client_id": string,"created_at": string,"id": string,"method": string,"note": string | null,"received_on": string,"recorded_by": string,"updated_at": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"billing_month": string,"client_id": string,"created_at"?: string,"id": string,"method": string,"note"?: string | null,"received_on": string,"recorded_by": string,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"billing_month"?: string,"client_id"?: string,"created_at"?: string,"id"?: string,"method"?: string,"note"?: string | null,"received_on"?: string,"recorded_by"?: string,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"discipline": string | null,"display_name": string,"employment_status": string,"id": string,"is_active": boolean,"job_title": string | null,"resigned_on": string | null,"role": string,"updated_at": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"discipline"?: string | null,"display_name": string,"employment_status"?: string,"id": string,"is_active"?: boolean,"job_title"?: string | null,"resigned_on"?: string | null,"role": string,"updated_at"?: string,"username": string
                  }
                  Update: {
                    "created_at"?: string,"discipline"?: string | null,"display_name"?: string,"employment_status"?: string,"id"?: string,"is_active"?: boolean,"job_title"?: string | null,"resigned_on"?: string | null,"role"?: string,"updated_at"?: string,"username"?: string
                  }
                  Relationships: [
                    
                  ]
                },"service_rates": {
                  Row: {
                    "overtime_rate_per_minute": number | null,"rate": number,"service_type_id": string,"tolerance_minutes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "overtime_rate_per_minute"?: number | null,"rate": number,"service_type_id": string,"tolerance_minutes"?: number
                  }
                  Update: {
                    "overtime_rate_per_minute"?: number | null,"rate"?: number,"service_type_id"?: string,"tolerance_minutes"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_rates_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: true
      referencedRelation: "service_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_rates_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: true
      referencedRelation: "service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_rates_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: true
      referencedRelation: "therapist_service_types"
      referencedColumns: ["id"]
    }
                  ]
                },"service_types": {
                  Row: {
                    "billable": boolean,"billing_unit": string,"category": string,"code": string,"consumes_quota": boolean,"created_at": string,"id": string,"is_active": boolean,"name": string,"standard_duration_minutes": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billable"?: boolean,"billing_unit"?: string,"category"?: string,"code": string,"consumes_quota"?: boolean,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"standard_duration_minutes"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "billable"?: boolean,"billing_unit"?: string,"category"?: string,"code"?: string,"consumes_quota"?: boolean,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"standard_duration_minutes"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"session_billing": {
                  Row: {
                    "billed_duration_minutes": number,"overtime_billed": boolean,"overtime_charge": number,"session_id": string,"session_value": number,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "billed_duration_minutes": number,"overtime_billed"?: boolean,"overtime_charge"?: number,"session_id": string,"session_value": number,"unit_price": number
                  }
                  Update: {
                    "billed_duration_minutes"?: number,"overtime_billed"?: boolean,"overtime_charge"?: number,"session_id"?: string,"session_value"?: number,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_billing_session_id_fkey"
      columns: ["session_id"]
isOneToOne: true
      referencedRelation: "admin_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_billing_session_id_fkey"
      columns: ["session_id"]
isOneToOne: true
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_billing_session_id_fkey"
      columns: ["session_id"]
isOneToOne: true
      referencedRelation: "therapist_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"session_revisions": {
                  Row: {
                    "after": NonNullable<Json>,"before": Json | null,"changed_at": string,"changed_by": string,"id": string,"kind": string,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "after": NonNullable<Json>,"before"?: Json | null,"changed_at"?: string,"changed_by": string,"id"?: string,"kind": string,"session_id": string
                  }
                  Update: {
                    "after"?: NonNullable<Json>,"before"?: Json | null,"changed_at"?: string,"changed_by"?: string,"id"?: string,"kind"?: string,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_revisions_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_revisions_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "admin_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_revisions_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_revisions_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "therapist_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"sessions": {
                  Row: {
                    "admin_note": string | null,"attendance_code": string,"client_id": string,"created_at": string,"deleted_at": string | null,"deleted_by": string | null,"duration_minutes": number,"id": string,"overtime_minutes": number | null,"package_id": string | null,"replaces_session_id": string | null,"reported_at": string | null,"reported_attendance_code": string | null,"reported_duration_minutes": number | null,"reported_overtime_minutes": number | null,"reported_service_date": string | null,"schedule_entry_id": string | null,"scheduled_duration_minutes": number | null,"service_date": string,"service_type_id": string,"status": string,"submitted_by": string,"therapist_id": string,"updated_at": string,"updated_by": string,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_note"?: string | null,"attendance_code"?: string,"client_id": string,"created_at"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"duration_minutes": number,"id": string,"overtime_minutes"?: number | null,"package_id"?: string | null,"replaces_session_id"?: string | null,"reported_at"?: string | null,"reported_attendance_code"?: string | null,"reported_duration_minutes"?: number | null,"reported_overtime_minutes"?: number | null,"reported_service_date"?: string | null,"schedule_entry_id"?: string | null,"scheduled_duration_minutes"?: number | null,"service_date": string,"service_type_id": string,"status"?: string,"submitted_by": string,"therapist_id": string,"updated_at"?: string,"updated_by": string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "admin_note"?: string | null,"attendance_code"?: string,"client_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"duration_minutes"?: number,"id"?: string,"overtime_minutes"?: number | null,"package_id"?: string | null,"replaces_session_id"?: string | null,"reported_at"?: string | null,"reported_attendance_code"?: string | null,"reported_duration_minutes"?: number | null,"reported_overtime_minutes"?: number | null,"reported_service_date"?: string | null,"schedule_entry_id"?: string | null,"scheduled_duration_minutes"?: number | null,"service_date"?: string,"service_type_id"?: string,"status"?: string,"submitted_by"?: string,"therapist_id"?: string,"updated_at"?: string,"updated_by"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sessions_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "client_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "therapist_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_replaces_session_id_fkey"
      columns: ["replaces_session_id"]
isOneToOne: false
      referencedRelation: "admin_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_replaces_session_id_fkey"
      columns: ["replaces_session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_replaces_session_id_fkey"
      columns: ["replaces_session_id"]
isOneToOne: false
      referencedRelation: "therapist_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_schedule_entry_id_fkey"
      columns: ["schedule_entry_id"]
isOneToOne: false
      referencedRelation: "package_schedules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "therapist_service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_therapist_id_fkey"
      columns: ["therapist_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"therapist_clients": {
                  Row: {
                    "client_id": string,"created_at": string,"therapist_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"therapist_id": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"therapist_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "therapist_clients_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "therapist_clients_therapist_id_fkey"
      columns: ["therapist_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "admin_sessions": {
                  Row: {
                    "admin_note": string | null,"attendance_code": string,"billed_duration_minutes": number,"client_id": string,"created_at": string,"deleted_at": string | null,"deleted_by": string | null,"duration_minutes": number,"id": string,"overtime_billed": boolean,"overtime_charge": number,"overtime_minutes": number | null,"package_id": string | null,"replaces_session_id": string | null,"reported_at": string | null,"reported_attendance_code": string | null,"reported_duration_minutes": number | null,"reported_overtime_minutes": number | null,"reported_service_date": string | null,"schedule_entry_id": string | null,"scheduled_duration_minutes": number | null,"service_date": string,"service_type_id": string,"session_value": number,"status": string,"submitted_by": string,"therapist_id": string,"unit_price": number,"updated_at": string,"updated_by": string,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "sessions_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "client_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "therapist_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_replaces_session_id_fkey"
      columns: ["replaces_session_id"]
isOneToOne: false
      referencedRelation: "admin_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_replaces_session_id_fkey"
      columns: ["replaces_session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_replaces_session_id_fkey"
      columns: ["replaces_session_id"]
isOneToOne: false
      referencedRelation: "therapist_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_schedule_entry_id_fkey"
      columns: ["schedule_entry_id"]
isOneToOne: false
      referencedRelation: "package_schedules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "therapist_service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_therapist_id_fkey"
      columns: ["therapist_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"client_packages": {
                  Row: {
                    "base_total": number,"billing_unit": string,"client_id": string,"created_at": string,"created_by": string,"duration_minutes": number | null,"effective_total": number | null,"evaluation_total": number,"forfeited_sessions": number,"id": string,"overtime_rate_per_minute": number | null,"overtime_total": number,"paid_total": number,"payment_status": string | null,"quota": number,"registration_fee": number,"remaining_billing": number | null,"remaining_quota": number | null,"service_type_id": string,"start_month": string,"status": string,"stopped_on": string | null,"tolerance_minutes": number,"unit_rate": number,"updated_at": string,"updated_by": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "packages_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "therapist_service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"service_catalog": {
                  Row: {
                    "billable": boolean,"billing_unit": string,"category": string,"code": string,"consumes_quota": boolean,"created_at": string,"id": string,"is_active": boolean,"name": string,"overtime_rate_per_minute": number | null,"rate": number,"standard_duration_minutes": number | null,"tolerance_minutes": number,"updated_at": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"therapist_packages": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string,"duration_minutes": number | null,"forfeited_sessions": number,"id": string,"quota": number,"remaining_quota": number | null,"service_type_id": string,"start_month": string,"status": string,"stopped_on": string | null,"updated_at": string,"updated_by": string
                  }
                  ComputedFields: never
                  Insert: {
                           "client_id"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"duration_minutes"?: number | null,"forfeited_sessions"?: number | null,"id"?: string | null,"quota"?: number | null,"remaining_quota"?: never,"service_type_id"?: string | null,"start_month"?: string | null,"status"?: string | null,"stopped_on"?: string | null,"updated_at"?: string | null,"updated_by"?: string | null
                         }
                        Update: {
                           "client_id"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"duration_minutes"?: number | null,"forfeited_sessions"?: number | null,"id"?: string | null,"quota"?: number | null,"remaining_quota"?: never,"service_type_id"?: string | null,"start_month"?: string | null,"status"?: string | null,"stopped_on"?: string | null,"updated_at"?: string | null,"updated_by"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "packages_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "therapist_service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packages_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"therapist_service_types": {
                  Row: {
                    "billing_unit": string,"category": string,"code": string,"consumes_quota": boolean,"id": string,"is_active": boolean,"name": string,"standard_duration_minutes": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "billing_unit"?: string | null,"category"?: string | null,"code"?: string | null,"consumes_quota"?: boolean | null,"id"?: string | null,"is_active"?: boolean | null,"name"?: string | null,"standard_duration_minutes"?: number | null
                         }
                        Update: {
                           "billing_unit"?: string | null,"category"?: string | null,"code"?: string | null,"consumes_quota"?: boolean | null,"id"?: string | null,"is_active"?: boolean | null,"name"?: string | null,"standard_duration_minutes"?: number | null
                         }
                        Relationships: [
                    
                  ]
                },"therapist_sessions": {
                  Row: {
                    "admin_note": string | null,"attendance_code": string,"client_id": string,"created_at": string,"deleted_at": string | null,"deleted_by": string | null,"duration_minutes": number,"id": string,"overtime_minutes": number | null,"package_id": string | null,"replaces_session_id": string | null,"reported_at": string | null,"reported_attendance_code": string | null,"reported_duration_minutes": number | null,"reported_overtime_minutes": number | null,"reported_service_date": string | null,"schedule_entry_id": string | null,"scheduled_duration_minutes": number | null,"service_date": string,"service_type_id": string,"status": string,"submitted_by": string,"therapist_id": string,"updated_at": string,"updated_by": string,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "admin_note"?: string | null,"attendance_code"?: string | null,"client_id"?: string | null,"created_at"?: string | null,"deleted_at"?: string | null,"deleted_by"?: string | null,"duration_minutes"?: number | null,"id"?: string | null,"overtime_minutes"?: number | null,"package_id"?: string | null,"replaces_session_id"?: string | null,"reported_at"?: string | null,"reported_attendance_code"?: string | null,"reported_duration_minutes"?: number | null,"reported_overtime_minutes"?: number | null,"reported_service_date"?: string | null,"schedule_entry_id"?: string | null,"scheduled_duration_minutes"?: number | null,"service_date"?: string | null,"service_type_id"?: string | null,"status"?: string | null,"submitted_by"?: string | null,"therapist_id"?: string | null,"updated_at"?: string | null,"updated_by"?: string | null,"verified_at"?: string | null,"verified_by"?: string | null
                         }
                        Update: {
                           "admin_note"?: string | null,"attendance_code"?: string | null,"client_id"?: string | null,"created_at"?: string | null,"deleted_at"?: string | null,"deleted_by"?: string | null,"duration_minutes"?: number | null,"id"?: string | null,"overtime_minutes"?: number | null,"package_id"?: string | null,"replaces_session_id"?: string | null,"reported_at"?: string | null,"reported_attendance_code"?: string | null,"reported_duration_minutes"?: number | null,"reported_overtime_minutes"?: number | null,"reported_service_date"?: string | null,"schedule_entry_id"?: string | null,"scheduled_duration_minutes"?: number | null,"service_date"?: string | null,"service_type_id"?: string | null,"status"?: string | null,"submitted_by"?: string | null,"therapist_id"?: string | null,"updated_at"?: string | null,"updated_by"?: string | null,"verified_at"?: string | null,"verified_by"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "sessions_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "client_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "therapist_packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_replaces_session_id_fkey"
      columns: ["replaces_session_id"]
isOneToOne: false
      referencedRelation: "admin_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_replaces_session_id_fkey"
      columns: ["replaces_session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_replaces_session_id_fkey"
      columns: ["replaces_session_id"]
isOneToOne: false
      referencedRelation: "therapist_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_schedule_entry_id_fkey"
      columns: ["schedule_entry_id"]
isOneToOne: false
      referencedRelation: "package_schedules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_service_type_id_fkey"
      columns: ["service_type_id"]
isOneToOne: false
      referencedRelation: "therapist_service_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_therapist_id_fkey"
      columns: ["therapist_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "admin_bulk_schedule":
{ Args: { "p_dates": (string)[],"p_duration_minutes": number,"p_package_id": string,"p_therapist_id": string }; Returns: {
              "created_at": string,
"created_by": string,
"duration_minutes": number,
"id": string,
"moved_at": string | null,
"moved_by": string | null,
"moved_from_date": string | null,
"package_id": string,
"scheduled_date": string,
"therapist_id": string,
"updated_at": string,
"updated_by": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "package_schedules"
        isOneToOne: false
        isSetofReturn: true
      } },
"admin_close_month":
{ Args: { "p_month": string,"p_note"?: string }; Returns: {
              "closed_at": string,
"closed_by": string,
"month": string,
"note": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "month_closings"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_correct_session":
{ Args: { "p_admin_note"?: string,"p_attendance_code"?: string,"p_duration_minutes": number,"p_expected_updated_at": string,"p_overtime_billed"?: boolean,"p_overtime_minutes"?: number,"p_package_id": string,"p_replaces_session_id"?: string,"p_service_date": string,"p_service_type_id": string,"p_session_id": string,"p_therapist_id": string }; Returns: {
              "admin_note": string | null,
"attendance_code": string,
"billed_duration_minutes": number,
"client_id": string,
"created_at": string,
"deleted_at": string | null,
"deleted_by": string | null,
"duration_minutes": number,
"id": string,
"overtime_billed": boolean,
"overtime_charge": number,
"overtime_minutes": number | null,
"package_id": string | null,
"replaces_session_id": string | null,
"reported_at": string | null,
"reported_attendance_code": string | null,
"reported_duration_minutes": number | null,
"reported_overtime_minutes": number | null,
"reported_service_date": string | null,
"schedule_entry_id": string | null,
"scheduled_duration_minutes": number | null,
"service_date": string,
"service_type_id": string,
"session_value": number,
"status": string,
"submitted_by": string,
"therapist_id": string,
"unit_price": number,
"updated_at": string,
"updated_by": string,
"verified_at": string | null,
"verified_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "admin_sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_create_adjustment":
{ Args: { "p_adjustment_id": string,"p_amount_delta": number,"p_effective_month"?: string,"p_reason": string,"p_referenced_month": string,"p_target_id": string,"p_target_type": string }; Returns: {
              "amount_delta": number,
"created_at": string,
"created_by": string,
"effective_month": string,
"id": string,
"package_id": string | null,
"reason": string,
"referenced_month": string,
"target_id": string | null,
"target_type": string
            }
                          SetofOptions: {
        from: "*"
        to: "adjustments"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_create_package":
{ Args: { "p_client_id": string,"p_duration_minutes": number,"p_package_id": string,"p_quota": number,"p_service_type_id": string,"p_start_month": string }; Returns: {
              "base_total": number,
"billing_unit": string,
"client_id": string,
"created_at": string,
"created_by": string,
"duration_minutes": number | null,
"effective_total": number | null,
"evaluation_total": number,
"forfeited_sessions": number,
"id": string,
"overtime_rate_per_minute": number | null,
"overtime_total": number,
"paid_total": number,
"payment_status": string | null,
"quota": number,
"registration_fee": number,
"remaining_billing": number | null,
"remaining_quota": number | null,
"service_type_id": string,
"start_month": string,
"status": string,
"stopped_on": string | null,
"tolerance_minutes": number,
"unit_rate": number,
"updated_at": string,
"updated_by": string
            }
                          SetofOptions: {
        from: "*"
        to: "client_packages"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_delete_account":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"admin_delete_client":
{ Args: { "p_client_id": string }; Returns: undefined
                           },
"admin_delete_preview":
{ Args: { "p_id": string,"p_kind": string }; Returns: Json
                           },
"admin_delete_service_type":
{ Args: { "p_service_type_id": string }; Returns: undefined
                           },
"admin_delete_with_history":
{ Args: { "p_id": string,"p_kind": string }; Returns: undefined
                           },
"admin_link_session_to_package":
{ Args: { "p_expected_updated_at": string,"p_package_id": string,"p_session_id": string }; Returns: {
              "admin_note": string | null,
"attendance_code": string,
"billed_duration_minutes": number,
"client_id": string,
"created_at": string,
"deleted_at": string | null,
"deleted_by": string | null,
"duration_minutes": number,
"id": string,
"overtime_billed": boolean,
"overtime_charge": number,
"overtime_minutes": number | null,
"package_id": string | null,
"replaces_session_id": string | null,
"reported_at": string | null,
"reported_attendance_code": string | null,
"reported_duration_minutes": number | null,
"reported_overtime_minutes": number | null,
"reported_service_date": string | null,
"schedule_entry_id": string | null,
"scheduled_duration_minutes": number | null,
"service_date": string,
"service_type_id": string,
"session_value": number,
"status": string,
"submitted_by": string,
"therapist_id": string,
"unit_price": number,
"updated_at": string,
"updated_by": string,
"verified_at": string | null,
"verified_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "admin_sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_move_schedule":
{ Args: { "p_expected_updated_at": string,"p_new_date": string,"p_schedule_id": string }; Returns: {
              "created_at": string,
"created_by": string,
"duration_minutes": number,
"id": string,
"moved_at": string | null,
"moved_by": string | null,
"moved_from_date": string | null,
"package_id": string,
"scheduled_date": string,
"therapist_id": string,
"updated_at": string,
"updated_by": string
            }
                          SetofOptions: {
        from: "*"
        to: "package_schedules"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_record_session":
{ Args: { "p_admin_note"?: string,"p_attendance_code": string,"p_client_id": string,"p_duration_minutes": number,"p_overtime_billed"?: boolean,"p_overtime_minutes"?: number,"p_package_id": string,"p_replaces_session_id"?: string,"p_service_date": string,"p_service_type_id": string,"p_session_id": string,"p_therapist_id": string }; Returns: {
              "admin_note": string | null,
"attendance_code": string,
"billed_duration_minutes": number,
"client_id": string,
"created_at": string,
"deleted_at": string | null,
"deleted_by": string | null,
"duration_minutes": number,
"id": string,
"overtime_billed": boolean,
"overtime_charge": number,
"overtime_minutes": number | null,
"package_id": string | null,
"replaces_session_id": string | null,
"reported_at": string | null,
"reported_attendance_code": string | null,
"reported_duration_minutes": number | null,
"reported_overtime_minutes": number | null,
"reported_service_date": string | null,
"schedule_entry_id": string | null,
"scheduled_duration_minutes": number | null,
"service_date": string,
"service_type_id": string,
"session_value": number,
"status": string,
"submitted_by": string,
"therapist_id": string,
"unit_price": number,
"updated_at": string,
"updated_by": string,
"verified_at": string | null,
"verified_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "admin_sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_save_service_type":
{ Args: { "p_billable"?: boolean,"p_billing_unit": string,"p_category": string,"p_code": string,"p_consumes_quota"?: boolean,"p_id": string,"p_is_active"?: boolean,"p_name": string,"p_overtime_rate_per_minute"?: number,"p_rate": number,"p_standard_duration_minutes"?: number,"p_tolerance_minutes"?: number }; Returns: {
              "billable": boolean,
"billing_unit": string,
"category": string,
"code": string,
"consumes_quota": boolean,
"created_at": string,
"id": string,
"is_active": boolean,
"name": string,
"overtime_rate_per_minute": number | null,
"rate": number,
"standard_duration_minutes": number | null,
"tolerance_minutes": number,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "service_catalog"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_stop_package":
{ Args: { "p_expected_updated_at": string,"p_package_id": string,"p_stopped_on": string }; Returns: {
              "base_total": number,
"billing_unit": string,
"client_id": string,
"created_at": string,
"created_by": string,
"duration_minutes": number | null,
"effective_total": number | null,
"evaluation_total": number,
"forfeited_sessions": number,
"id": string,
"overtime_rate_per_minute": number | null,
"overtime_total": number,
"paid_total": number,
"payment_status": string | null,
"quota": number,
"registration_fee": number,
"remaining_billing": number | null,
"remaining_quota": number | null,
"service_type_id": string,
"start_month": string,
"status": string,
"stopped_on": string | null,
"tolerance_minutes": number,
"unit_rate": number,
"updated_at": string,
"updated_by": string
            }
                          SetofOptions: {
        from: "*"
        to: "client_packages"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_verify_session":
{ Args: { "p_expected_updated_at": string,"p_overtime_billed"?: boolean,"p_session_id": string }; Returns: {
              "admin_note": string | null,
"attendance_code": string,
"billed_duration_minutes": number,
"client_id": string,
"created_at": string,
"deleted_at": string | null,
"deleted_by": string | null,
"duration_minutes": number,
"id": string,
"overtime_billed": boolean,
"overtime_charge": number,
"overtime_minutes": number | null,
"package_id": string | null,
"replaces_session_id": string | null,
"reported_at": string | null,
"reported_attendance_code": string | null,
"reported_duration_minutes": number | null,
"reported_overtime_minutes": number | null,
"reported_service_date": string | null,
"schedule_entry_id": string | null,
"scheduled_duration_minutes": number | null,
"service_date": string,
"service_type_id": string,
"session_value": number,
"status": string,
"submitted_by": string,
"therapist_id": string,
"unit_price": number,
"updated_at": string,
"updated_by": string,
"verified_at": string | null,
"verified_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "admin_sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"assert_active_account":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,
"discipline": string | null,
"display_name": string,
"employment_status": string,
"id": string,
"is_active": boolean,
"job_title": string | null,
"resigned_on": string | null,
"role": string,
"updated_at": string,
"username": string
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"billing_hourly_charge":
{ Args: { "p_minutes": number,"p_rate_per_hour": number,"p_rate_per_minute": number,"p_tolerance": number }; Returns: number
                           },
"billing_session_charge":
{ Args: { "p_minutes": number,"p_rate": number,"p_rate_per_minute": number,"p_tolerance": number,"p_unit": string }; Returns: number
                           },
"delete_pending_session":
{ Args: { "p_expected_updated_at": string,"p_session_id": string }; Returns: {
              "admin_note": string | null,
"attendance_code": string,
"client_id": string,
"created_at": string,
"deleted_at": string | null,
"deleted_by": string | null,
"duration_minutes": number,
"id": string,
"overtime_minutes": number | null,
"package_id": string | null,
"replaces_session_id": string | null,
"reported_at": string | null,
"reported_attendance_code": string | null,
"reported_duration_minutes": number | null,
"reported_overtime_minutes": number | null,
"reported_service_date": string | null,
"schedule_entry_id": string | null,
"scheduled_duration_minutes": number | null,
"service_date": string,
"service_type_id": string,
"status": string,
"submitted_by": string,
"therapist_id": string,
"updated_at": string,
"updated_by": string,
"verified_at": string | null,
"verified_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "therapist_sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"has_own_session_for_client":
{ Args: { "p_client_id": string }; Returns: boolean
                           },
"has_own_session_for_profile":
{ Args: { "p_profile_id": string }; Returns: boolean
                           },
"has_own_session_for_service":
{ Args: { "p_service_type_id": string }; Returns: boolean
                           },
"is_active_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_active_finance":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_active_therapist":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mark_notifications_read":
{ Args: { "ids": (string)[] }; Returns: number
                           },
"phase3_assert_open":
{ Args: { "p_date": string }; Returns: undefined
                           },
"phase3_assigned":
{ Args: { "p_client_id": string }; Returns: boolean
                           },
"phase3_check_month":
{ Args: { "p_month": string }; Returns: undefined
                           },
"phase3_check_therapist":
{ Args: { "p_client_id": string,"p_therapist_id": string }; Returns: undefined
                           },
"phase3_delete_scope":
{ Args: { "p_id": string,"p_kind": string }; Returns: Record<string, unknown>
                           },
"phase3_get_session":
{ Args: { "p_expected_updated_at": string,"p_own": boolean,"p_session_id": string }; Returns: {
              "admin_note": string | null,
"attendance_code": string,
"client_id": string,
"created_at": string,
"deleted_at": string | null,
"deleted_by": string | null,
"duration_minutes": number,
"id": string,
"overtime_minutes": number | null,
"package_id": string | null,
"replaces_session_id": string | null,
"reported_at": string | null,
"reported_attendance_code": string | null,
"reported_duration_minutes": number | null,
"reported_overtime_minutes": number | null,
"reported_service_date": string | null,
"schedule_entry_id": string | null,
"scheduled_duration_minutes": number | null,
"service_date": string,
"service_type_id": string,
"status": string,
"submitted_by": string,
"therapist_id": string,
"updated_at": string,
"updated_by": string,
"verified_at": string | null,
"verified_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"phase3_lock":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"phase3_month":
{ Args: { "p_date": string }; Returns: string
                           },
"phase3_package_events":
{ Args: Record<PropertyKey, never>; Returns: {
              "amount": number,"event_date": string,"extra": number,"kind": string,"label": string,"package_id": string,"ref_id": string
            }[]
                           },
"phase3_payment_json":
{ Args: { "p_payment_id": string }; Returns: Json
                           },
"phase3_price_session":
{ Args: { "p_bill_overtime": boolean,"p_reset_rate"?: boolean,"p_session_id": string }; Returns: undefined
                           },
"phase3_quota_used":
{ Args: { "p_before"?: string,"p_package_id": string }; Returns: number
                           },
"phase3_remaining":
{ Args: { "p_package_id": string }; Returns: number
                           },
"phase3_require_staff":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"phase3_require_therapist":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"phase3_session_audit":
{ Args: { "p_after": Omit<Database["public"]['Tables']["sessions"]['Row'], Database["public"]['Tables']["sessions"]['ComputedFields']>,"p_before": Omit<Database["public"]['Tables']["sessions"]['Row'], Database["public"]['Tables']["sessions"]['ComputedFields']>,"p_kind": string }; Returns: undefined
                           },
"phase3_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"phase3_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"phase3_used_until":
{ Args: { "p_end": string,"p_package_id": string }; Returns: number
                           },
"phase3_work_minutes":
{ Args: { "p_code": string,"p_duration": number,"p_scheduled": number }; Returns: number
                           },
"record_package_payment":
{ Args: { "p_allocations": Json,"p_amount": number,"p_client_id": string,"p_method": string,"p_note": string,"p_payment_id": string,"p_received_on": string }; Returns: Json
                           },
"report_attendance_summary":
{ Args: { "p_month": string }; Returns: Json
                           },
"report_attendance_trend":
{ Args: { "p_month": string,"p_months"?: number }; Returns: Json
                           },
"report_client_ledger":
{ Args: { "p_client_id": string,"p_month"?: string }; Returns: Json
                           },
"report_evaluation_due":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"report_finance_month":
{ Args: { "p_month": string }; Returns: Json
                           },
"report_service_hours":
{ Args: { "p_month": string }; Returns: Json
                           },
"report_therapist_discrepancy":
{ Args: { "p_month": string }; Returns: Json
                           },
"report_therapist_hours":
{ Args: { "p_month": string }; Returns: Json
                           },
"submit_session":
{ Args: { "p_attendance_code"?: string,"p_client_id": string,"p_duration_minutes": number,"p_overtime_minutes"?: number,"p_package_id": string,"p_replaces_session_id"?: string,"p_service_date": string,"p_service_type_id": string,"p_session_id": string }; Returns: {
              "admin_note": string | null,
"attendance_code": string,
"client_id": string,
"created_at": string,
"deleted_at": string | null,
"deleted_by": string | null,
"duration_minutes": number,
"id": string,
"overtime_minutes": number | null,
"package_id": string | null,
"replaces_session_id": string | null,
"reported_at": string | null,
"reported_attendance_code": string | null,
"reported_duration_minutes": number | null,
"reported_overtime_minutes": number | null,
"reported_service_date": string | null,
"schedule_entry_id": string | null,
"scheduled_duration_minutes": number | null,
"service_date": string,
"service_type_id": string,
"status": string,
"submitted_by": string,
"therapist_id": string,
"updated_at": string,
"updated_by": string,
"verified_at": string | null,
"verified_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "therapist_sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"update_pending_session":
{ Args: { "p_attendance_code"?: string,"p_duration_minutes": number,"p_expected_updated_at": string,"p_overtime_minutes"?: number,"p_replaces_session_id"?: string,"p_service_date": string,"p_session_id": string }; Returns: {
              "admin_note": string | null,
"attendance_code": string,
"client_id": string,
"created_at": string,
"deleted_at": string | null,
"deleted_by": string | null,
"duration_minutes": number,
"id": string,
"overtime_minutes": number | null,
"package_id": string | null,
"replaces_session_id": string | null,
"reported_at": string | null,
"reported_attendance_code": string | null,
"reported_duration_minutes": number | null,
"reported_overtime_minutes": number | null,
"reported_service_date": string | null,
"schedule_entry_id": string | null,
"scheduled_duration_minutes": number | null,
"service_date": string,
"service_type_id": string,
"status": string,
"submitted_by": string,
"therapist_id": string,
"updated_at": string,
"updated_by": string,
"verified_at": string | null,
"verified_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "therapist_sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"void_payment":
{ Args: { "p_payment_id": string,"p_reason": string }; Returns: Json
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
