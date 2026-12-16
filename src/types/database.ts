// Placeholder written from supabase/README.md "Fase 3 (0004): kontrak final".
// `npm run gen:types` overwrites this file with the generated schema against a running local stack.
export type Database = {
  public: {
    Tables: {
      service_types: unknown;
      service_rates: unknown;
      therapist_clients: unknown;
      profiles: unknown;
      clients: unknown;
      clinic_settings: unknown;
      packages: unknown;
      package_schedules: unknown;
      sessions: unknown;
      package_payments: unknown;
      package_payment_allocations: unknown;
      month_closings: unknown;
      adjustments: unknown;
      notifications: unknown;
      session_revisions: unknown;
    };
    Views: {
      therapist_service_types: unknown;
      service_catalog: unknown;
      therapist_packages: unknown;
      client_packages: unknown;
      therapist_sessions: unknown;
      admin_sessions: unknown;
    };
    Functions: {
      assert_active_account: unknown;
      admin_save_service_type: unknown;
      admin_create_package: unknown;
      admin_stop_package: unknown;
      admin_bulk_schedule: unknown;
      admin_move_schedule: unknown;
      submit_session: unknown;
      update_pending_session: unknown;
      delete_pending_session: unknown;
      admin_record_session: unknown;
      admin_correct_session: unknown;
      admin_verify_session: unknown;
      admin_link_session_to_package: unknown;
      mark_notifications_read: unknown;
      record_package_payment: unknown;
      void_payment: unknown;
      admin_close_month: unknown;
      admin_create_adjustment: unknown;
      report_finance_month: unknown;
      report_client_ledger: unknown;
      report_attendance_summary: unknown;
      report_therapist_hours: unknown;
      report_therapist_discrepancy: unknown;
    };
  };
};
