# Setting up your portfolio

There are two sites:

- **Public site**, what visitors see: http://localhost:4000
- **Admin site**, only for you: http://localhost:4001

**Just want to look?** Double-click **Start website.bat** now. Without accounts it runs in practice mode:
everything opens, but changes are forgotten when you stop and uploads are off.

To keep changes and upload videos, you need two free accounts. Make them yourself, and never send anyone the keys.

## Step 1: MongoDB Atlas (keeps titles, order and details)

1. Sign up at https://www.mongodb.com/atlas and create a **free** cluster.
2. Create a database user. Use a password with only letters and numbers.
3. Under **Network Access**, add your current IP address.
4. Choose **Connect**, then **Drivers**, and copy the address that starts with `mongodb+srv://`.
5. Open `server/.env` in Notepad and paste it after `MONGODB_URI=`.
   Replace `<db_password>` with your database password, and write `portfolio` before the `?`,
   like `...mongodb.net/portfolio?...`

## Step 2: Cloudinary (keeps the videos)

1. Sign up at https://cloudinary.com with the **free** plan.
2. Open **API Keys** and copy the **API environment variable**.
3. In `server/.env`, paste it so the line reads `CLOUDINARY_URL=cloudinary://...`
   (the words `CLOUDINARY_URL=` must appear only once). Put your real key and secret in it.

The free plan accepts videos up to 100 MB each and has a monthly usage limit.
Export big videos at 1080p before uploading.

## Step 3: Start

1. Double-click **Start website.bat**. Both sites open. If a page is not ready yet, refresh it.
2. On the admin site, create your password.
3. Press **Move to Cloudinary** to send your current videos there.

## Everyday use

- **Add video**: choose a section, write a title, upload, and save.
- **Before and after**: both clips must start at the same moment and be the same length.
- **YouTube videos**: paste the link, no upload needed.
- **Site details**: showreel, bio and contact.

## For developers

- `npm run dev` runs everything with live reload (public 5173, admin 5174). `npm test` runs the server tests.
- Run `npm run build` after changing code.
- Any normal server: run it twice, with `SITE=public` and `SITE=admin`, both with `NODE_ENV=production`, `TRUST_PROXY=1`,
  `MONGODB_URI` and `CLOUDINARY_URL`.

## Online with Vercel

Make two Vercel projects from the same GitHub repository. Leave Root Directory and the build settings as they are
(`vercel.json` sets them). Give each project three environment variables: `SITE` (`public` or `admin`), `MONGODB_URI`
and `CLOUDINARY_URL`. In Atlas, Network Access must allow Vercel (`0.0.0.0/0`).

First, on your own computer: create the admin password and press "Move to Cloudinary".
Every `git push` updates both websites.
