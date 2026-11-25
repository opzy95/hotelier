import { Helmet } from 'react-helmet-async'

const WEBSITE_URL = (import.meta.env.VITE_SITE_URL || 'https://hospitality-inky.vercel.app').replace(/\/+$/, '')

export type SEOProps = {
  title: string
  description: string
  path: string
  noindex?: boolean
  image?: string
}

function canonicalUrl(path: string) {
  const pathname = path.split(/[?#]/, 1)[0] || '/'
  return `${WEBSITE_URL}/${pathname.replace(/^\/+/, '')}`.replace(/\/$/, pathname === '/' ? '/' : '')
}

function absoluteUrl(path: string) {
  return new URL(path, `${WEBSITE_URL}/`).toString()
}

export default function SEO({ title, description, path, noindex = false, image }: SEOProps) {
  const url = canonicalUrl(path)

  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      <meta name="robots" content={noindex ? 'noindex, nofollow' : 'index, follow'} />
      <link rel="canonical" href={url} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content="website" />
      {image && <meta property="og:image" content={absoluteUrl(image)} />}
      <meta name="twitter:card" content={image ? 'summary_large_image' : 'summary'} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      {image && <meta name="twitter:image" content={absoluteUrl(image)} />}
    </Helmet>
  )
}
