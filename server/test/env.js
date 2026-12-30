// Must load before the Cloudinary library: tells it to talk to the pretend server, not the internet.
process.env.CLOUDINARY_URL = 'cloudinary://123:test-secret@demo-test?upload_prefix=http://127.0.0.1:9';
