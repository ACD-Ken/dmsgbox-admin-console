# DMsgBox Admin Console - Device Management

A web-based admin dashboard for managing DMsgBox devices and revoking access to devices registered on user accounts.

## Features

- **Admin Authentication**: Secure login with Supabase authentication
- **Device List View**: View all devices with search and filtering
- **Device Details**: View detailed information about any registered device
- **Device Revocation**: Revoke access to specific devices with optional reason
- **Real-time Statistics**: Track total, active, and revoked devices
- **Responsive Design**: Works on desktop and tablet screens

## Deployment

GitHub Pages publishes the artifact from the Pages workflow. Configure the Pages source as **GitHub Actions**. The workflow runs the security and build checks for pull requests and publishes the artifact from `main`.

The build copies the eight files listed in `scripts/build-pages.mjs` to `dist/`. Add a file to the list only when a public console route needs it. Keep diagnostics, development files and server credentials in protected environments.

Run the checks locally with Node.js 24:

```bash
node --test
node scripts/build-pages.mjs
```

The build requires an output directory that does not already exist. Pass a different path as the first argument when rerunning locally.

## Configuration

The console uses a publishable Supabase client key. Row-level security protects database reads. Privileged device and approval operations use the administrator Edge Function, which verifies the role and MFA.

## Usage

### Login

1. Open the admin console in your browser.
2. Follow the shared DMsgBox administrator sign-in link and complete MFA.
3. The console verifies your administrator grant before showing device or approval details.

### View Devices

- All registered devices are displayed in a table
- Use the search bar to find specific devices
- Filter by status (Active/Revoked)
- Click "View" to see device details

### Revoke a Device

1. Find the device in the list
2. Click the "Revoke" button
3. Enter optional reason for revocation
4. Confirm revocation

**Effect**: The revoked device will be logged out immediately and unable to access the account. A revocation audit log entry is created for compliance.

## Architecture

### Frontend
- **HTML5**: Semantic markup
- **CSS3**: Modern responsive design with CSS variables
- **JavaScript ES6+**: Async/await, fetch API
- **Supabase JS SDK**: Real-time database access

### Backend
- **Supabase PostgreSQL**: Data storage
- **RLS Policies**: Row-level security for admin-only access
- **PL/pgSQL Functions**: `revoke_device()` RPC for secure revocation

### Data Flow

```
Admin Console
    ↓
Supabase JS SDK (Client-side)
    ↓
Supabase Auth (JWT verification)
    ↓
RLS Policies (Check admin role)
    ↓
PostgreSQL Database
```

## Security Considerations

1. Supabase Auth establishes the browser session and verifies the administrator’s second factor.
2. RLS and the admin Edge Function enforce privileged access on the server.
3. Keep production diagnostics and service-role keys out of the Pages build.
4. Use HTTPS for the published console.

## Database Queries

### List All Devices (Admin)

```sql
SELECT * FROM devices WHERE auth.uid() = user_id 
OR EXISTS (
    SELECT 1 FROM user_profiles 
    WHERE id = auth.uid() AND role = 'admin'
);
```

### Revoke Device (Admin Only)

```sql
SELECT revoke_device(
    p_device_id := '...',
    p_reason := 'Admin revocation'
);
```

## Monitoring & Analytics

Device revocations are logged in the `device_revocations` table for compliance:

```sql
SELECT * FROM device_revocations 
WHERE revoked_by = auth.uid()
ORDER BY revoked_at DESC;
```

## Troubleshooting

### "Permission denied" error

- **Cause**: Your user account doesn't have admin role
- **Solution**: Ask a Supabase admin to set your `user_profiles.role` to 'admin'

### Devices not loading

- **Cause**: Network or Supabase outage
- **Solution**: Check browser console for errors, verify Supabase status

### Revocation not working

- **Cause**: Device already revoked or deleted
- **Solution**: Refresh the page to get updated data

## Technical Details

### Response Format

```javascript
{
  id: "uuid",
  device_id: "device-uuid",
  device_name: "Samsung Galaxy S24",
  user_id: "user-uuid",
  is_revoked: false,
  created_at: "2026-04-28T10:00:00+00:00",
  last_active: "2026-04-28T10:30:00+00:00",
  revoked_at: null,
  revoked_by: null
}
```

### Revocation RPC Response

```javascript
{
  success: true,
  device_id: "uuid",
  revoked_at: "2026-04-28T10:35:00+00:00",
  message: "Device revoked successfully"
}
```

## Future Enhancements

- [ ] Bulk device revocation
- [ ] Device revocation scheduling
- [ ] Email notifications to users
- [ ] Advanced filtering (by date, status, user)
- [ ] Export device list to CSV
- [ ] Device activity history visualization
- [ ] Admin action audit trail

## Support

For issues or questions about the admin console, please check:
1. Browser console for JavaScript errors
2. Supabase dashboard logs
3. Network tab for failed API requests

## License

MIT - See LICENSE file in root directory

---

**Last Updated**: April 28, 2026  
**Version**: 1.0.0  
**Maintainer**: DMsgBox Team
