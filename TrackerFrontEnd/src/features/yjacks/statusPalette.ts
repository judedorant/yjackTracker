export type StatusTheme = {
  chart: string
  badgeBackground: string
  badgeText: string
}

const statusThemes: Record<string, StatusTheme> = {
  availablesurrender: {
    chart: '#357e66',
    badgeBackground: '#e3f0eb',
    badgeText: '#28634f',
  },
  availablesurrendered: {
    chart: '#357e66',
    badgeBackground: '#e3f0eb',
    badgeText: '#28634f',
  },
  defective: {
    chart: '#88b59a',
    badgeBackground: '#eaf3ed',
    badgeText: '#4c745b',
  },
  released: {
    chart: '#e3b765',
    badgeBackground: '#fff2d8',
    badgeText: '#87631f',
  },
  impound: {
    chart: '#6b91a1',
    badgeBackground: '#e6f0f3',
    badgeText: '#496f7e',
  },
}

const fallbackThemes: StatusTheme[] = [
  { chart: '#a896b6', badgeBackground: '#f0eaf4', badgeText: '#705e7d' },
  { chart: '#c87c65', badgeBackground: '#f8e8e2', badgeText: '#8a523f' },
]

const statusKey = (status: string) => status.toLowerCase().replace(/[^a-z0-9]/g, '')

export function isAdfStatus(status: string | null | undefined) {
  return /^(defective|lost)$/i.test(status?.trim() ?? '')
}

export function getStatusTheme(status: string): StatusTheme {
  const key = statusKey(status)
  const fallbackIndex = [...key].reduce((total, character) => total + character.charCodeAt(0), 0)
  return statusThemes[key] ?? fallbackThemes[fallbackIndex % fallbackThemes.length]
}
