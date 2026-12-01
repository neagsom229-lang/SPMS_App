const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads');
const PRODUCT_DIR = path.join(UPLOAD_ROOT, 'products');
fs.mkdirSync(PRODUCT_DIR, { recursive: true });

const DRIVER = String(process.env.STORAGE_DRIVER || 'local').toLowerCase();
const CDN_BASE = String(process.env.CDN_BASE_URL || '').replace(/\/+$/, '');
const S3_BUCKET = process.env.S3_BUCKET || '';
const S3_REGION = process.env.S3_REGION || process.env.AWS_REGION || '';
const S3_ENDPOINT = process.env.S3_ENDPOINT || '';
const S3_PUBLIC_BASE = String(process.env.S3_PUBLIC_BASE_URL || CDN_BASE || '').replace(/\/+$/, '');

let sharp;
function getSharp() {
  if (!sharp) sharp = require('sharp');
  return sharp;
}

let s3Client;
function getS3() {
  if (s3Client) return s3Client;
  const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
  const cfg = { region: S3_REGION || 'us-east-1' };
  if (S3_ENDPOINT) cfg.endpoint = S3_ENDPOINT;
  if (process.env.S3_FORCE_PATH_STYLE === 'true') cfg.forcePathStyle = true;
  if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
    cfg.credentials = { accessKeyId: process.env.AWS_ACCESS_KEY_ID, secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY };
  }
  s3Client = { client: new S3Client(cfg), PutObjectCommand };
  return s3Client;
}

function canUseS3() {
  return DRIVER === 's3' && S3_BUCKET && S3_REGION;
}

async function saveLocal(filename, buffer) {
  const fp = path.join(PRODUCT_DIR, filename);
  await fs.promises.writeFile(fp, buffer);
  const url = `/uploads/products/${filename}`;
  return CDN_BASE ? `${CDN_BASE}${url}` : url;
}

async function saveS3(key, buffer, contentType) {
  const { client, PutObjectCommand } = getS3();
  await client.send(new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: contentType,
    CacheControl: 'public, max-age=31536000, immutable',
  }));
  if (S3_PUBLIC_BASE) return `${S3_PUBLIC_BASE}/${key}`;
  if (S3_ENDPOINT) return `${S3_ENDPOINT.replace(/\/+$/, '')}/${S3_BUCKET}/${key}`;
  return `https://${S3_BUCKET}.s3.${S3_REGION}.amazonaws.com/${key}`;
}

async function save(filename, buffer, contentType) {
  if (canUseS3()) return saveS3(`products/${filename}`, buffer, contentType);
  return saveLocal(filename, buffer);
}

async function processProductImage(inputBuffer, mimetype) {
  const s = getSharp();
  const id = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
  const isGif = mimetype === 'image/gif';

  let mainBuf;
  let mainExt;
  let mainType;
  if (isGif) {
    // keep gif, but cap size
    mainBuf = await s(inputBuffer, { animated: true }).resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).gif().toBuffer();
    mainExt = '.gif'; mainType = 'image/gif';
  } else {
    mainBuf = await s(inputBuffer).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    mainExt = '.webp'; mainType = 'image/webp';
  }

  const thumbBuf = await s(inputBuffer, isGif ? { animated: true, page: 0 } : {})
    .rotate()
    .resize({ width: 400, height: 400, fit: 'cover' })
    .webp({ quality: 78 })
    .toBuffer();

  const mainName = `${id}${mainExt}`;
  const thumbName = `${id}-thumb.webp`;
  const [url, thumbnailUrl] = await Promise.all([
    save(mainName, mainBuf, mainType),
    save(thumbName, thumbBuf, 'image/webp'),
  ]);

  const meta = await s(mainBuf).metadata();
  return {
    url,
    thumbnailUrl,
    width: meta.width || null,
    height: meta.height || null,
    size: mainBuf.length,
    mimetype: mainType,
  };
}

module.exports = { processProductImage, canUseS3, PRODUCT_DIR };