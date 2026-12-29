import connect from '../../conformance/reference/peer.mjs'

export default async () => {
  const { callTool, credentials } = await connect()
  return { callTool, credentials }
}
