export async function request(path, options = {}) {
  const { body, headers, ...rest } = options
  const response = await fetch('/api' + path, {
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(data?.error || 'Request failed (' + response.status + ')')
  }
  return data
}

export const query = params => {
  const pairs = Object.entries(params).filter(([, value]) => value !== '' && value != null)
  return pairs.length ? '?' + new URLSearchParams(pairs).toString() : ''
}
