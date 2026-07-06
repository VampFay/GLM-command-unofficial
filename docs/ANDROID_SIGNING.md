# Android Signing Documentation

> **Never commit keystores, key.properties, or signing credentials to git.**

## Overview

Google Play uses **Play App Signing** for the app signing key. You use a separate **upload key** to sign AABs/APKs that you upload to Play Console. Play Console re-signs with the app signing key.

This means:

- Your **upload key** is used locally to sign builds.
- If you lose your upload key, you can reset it via Play Console (unlike the app signing key).
- The **app signing key** is managed by Google and never leaves their servers.

## Step 1: Create an upload key

```bash
keytool -genkey -v \
  -keystore upload-keystore.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias upload
```

You will be prompted for:

- Keystore password
- Key password (can be same as keystore)
- Name, organization, etc.

**Save the passwords securely.** If you lose them, you'll need to reset the upload key via Play Console.

## Step 2: Create key.properties

Copy `key.properties.example` to `apps/mobile/android/key.properties` and fill in:

```properties
storeFile=upload-keystore.jks
storePassword=your-keystore-password
keyAlias=upload
keyPassword=your-key-password
```

- `storeFile` can be a relative path (relative to `apps/mobile/android/app/`) or absolute.
- Place the keystore file at `apps/mobile/android/app/upload-keystore.jks` (or wherever `storeFile` points).

## Step 3: Verify .gitignore

The following entries are in `.gitignore`:

```
*.jks
*.keystore
key.properties
upload-keystore.jks
android/key.properties
apps/mobile/android/key.properties
```

**Verify before committing:**

```bash
git status
# Should NOT show key.properties or .jks files
```

## Step 4: Build signed release

```bash
# APK (for direct installation)
./scripts/mobile/build-android-release-apk.sh https://your-backend.example.com

# AAB (for Play Store upload)
./scripts/mobile/build-android-release-aab.sh https://your-backend.example.com
```

The build script checks for `key.properties` and will warn if it's missing.

## Step 5: Enroll in Play App Signing

When you upload your first AAB to Play Console:

1. Play Console will prompt you to enroll in Play App Signing.
2. Choose "Use a generated key" (recommended) or "Export + upload a key".
3. Google generates and stores the app signing key.
4. Your upload key is used for all subsequent uploads.

## CI/CD (future)

If you automate builds in CI (GitHub Actions, etc.):

1. Store the keystore as a base64-encoded secret.
2. Store key.properties contents as a secret.
3. In the workflow, decode the keystore + write key.properties before building.
4. Never print the keystore or key.properties in logs.

Example GitHub Actions snippet (for reference, not yet implemented):

```yaml
- name: Decode keystore
  run: echo "${{ secrets.ANDROID_KEYSTORE_BASE64 }}" | base64 -d > apps/mobile/android/app/upload-keystore.jks

- name: Write key.properties
  run: |
    cat > apps/mobile/android/key.properties << 'EOF'
    storeFile=upload-keystore.jks
    storePassword=${{ secrets.ANDROID_STORE_PASSWORD }}
    keyAlias=${{ secrets.ANDROID_KEY_ALIAS }}
    keyPassword=${{ secrets.ANDROID_KEY_PASSWORD }}
    EOF

- name: Build AAB
  run: ./scripts/mobile/build-android-release-aab.sh https://your-backend.example.com
```

## Troubleshooting

| Issue                      | Solution                                                                          |
| -------------------------- | --------------------------------------------------------------------------------- |
| "key.properties not found" | Create it per Step 2 above.                                                       |
| "Keystore file not found"  | Check `storeFile` path in key.properties.                                         |
| "Wrong keystore password"  | Verify the password. If lost, reset the upload key in Play Console.               |
| Build uses debug signing   | Ensure `key.properties` exists and is readable.                                   |
| Play Console rejects AAB   | Ensure you're using the upload key, not a random key. Enroll in Play App Signing. |
