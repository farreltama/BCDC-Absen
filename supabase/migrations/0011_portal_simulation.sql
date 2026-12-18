-- Gelombang 2, item 4: Simulasi Portal Terapis (A12) is a read-only admin view of a therapist's data.
-- Admin must be able to read a therapist's notifications to show them. Notification payloads
-- carry no money (checked by the confidentiality tests). Therapists still read only their own,
-- finance reads none, and marking as read stays with the recipient (mark_notifications_read).
create policy notifications_admin_read on public.notifications for select to authenticated
  using (public.is_active_admin());
