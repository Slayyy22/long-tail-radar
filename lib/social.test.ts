import { describe, expect, it } from 'vitest'
import { socialLinks } from '@/components/social-links'

describe('social links', () => {
  it('builds safe links from CoinGecko token info', () => {
    const links = socialLinks({
      websites: ['http://insecure.example', 'https://www.amep.site/home'],
      twitter: 'AmepOnSol',
      telegram: 'AmepOnSol',
    } as any)
    expect(links).toEqual([
      { key: 'web', label: 'amep.site', url: 'https://www.amep.site/home' },
      { key: 'x', label: '@AmepOnSol', url: 'https://x.com/AmepOnSol' },
      { key: 'tg', label: 'Telegram', url: 'https://t.me/AmepOnSol' },
    ])
  })

  it('drops handles that are not plain names', () => {
    expect(socialLinks({ websites: [], twitter: 'javascript:alert(1)', telegram: null } as any)).toEqual([])
  })
})
