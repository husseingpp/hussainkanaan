# Party Photo Cloud

A shared photo album for a party that deletes itself after a few hours.
Guests scan a QR code and add photos from any phone, with no app or account.

**Open it:** https://husseingpp.github.io/hussainkanaan/party/

## For the host
1. Enter a party name, how long to keep the photos and the host password.
2. Share the QR code or guest link. Save the host link for yourself.
3. Press **Download all** before the time is up. Deleted photos cannot be recovered.

## Good to know
- Anyone with the guest link can see, download and add photos.
- Photos are shrunk to 2048 px on the phone before sending, which also removes their location.
  "Send full-size originals" turns that off.
- Limits: 50 MB per file, 2,000 files per party, 500 MB for all parties together.
- Files are removed within about 10 minutes of the party ending.
- Supabase pauses unused free projects after about a week. Resume it before a party.

## How it is built
- `../public/party`: the page, plain JavaScript with no dependencies
- `supabase/functions/party`: checks every request. Deployed with JWT verification off,
  because guests have no account; the party code, host key and host password are checked instead.
- `supabase/migrations`: tables, storage bucket and clean-up functions
