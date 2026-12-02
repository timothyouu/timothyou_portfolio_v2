# Daily top-tracks setup

The About page shows up to five tracks from the last seven days. The [Update
top tracks workflow](../.github/workflows/update-top-tracks.yml) reads public
ListenBrainz listens, ranks by play count, and breaks ties by the most recent
play. It publishes the same JSON to Vercel Blob and commits a Pacific-dated
snapshot to `data/v2/top-tracks-snapshot.json`. A snapshot-only commit skips
the Vercel build. The site uses `data/v2/top-tracks.json` when it cannot read
the public Blob.

## Connect a listening source

1. Sign in to [ListenBrainz](https://listenbrainz.org/) with a MusicBrainz
   account and note your MusicBrainz username.
2. [Connect Spotify](https://listenbrainz.org/add-data/) and enable submission
   of your listens. ListenBrainz makes these records public. Use a single
   source for automatic submissions to avoid counting the same play twice.
3. Confirm at least one track appears under **Recent listens** on your
   ListenBrainz profile.

## Configure GitHub and Vercel

1. In the GitHub repository, open **Settings** → **Secrets and variables** →
   **Actions**. Set the repository variable `LISTENBRAINZ_USER` to your
   MusicBrainz username. Reading public listens requires no ListenBrainz token.
2. Set the repository secret `BLOB_READ_WRITE_TOKEN` for the existing public
   Vercel Blob store. Keep the token secret.
3. Run **Update top tracks** from the Actions tab on `main` and confirm it
   uploads the tracks and commits the snapshot. For a newly created Blob store,
   set `NEXT_PUBLIC_MUSIC_DATA_URL` in Vercel to the published public URL and
   redeploy the site.

An empty listening window, malformed track data, or a failed ListenBrainz
request preserves the last successful list. After an uncertain upload error,
check the public object before retrying. The Blob URL may serve a cached list
for up to five minutes.
