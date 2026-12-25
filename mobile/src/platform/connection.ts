import * as Network from 'expo-network';

export type Connection = 'wifi' | 'cellular' | 'offline';

/** Only Wi-Fi and Ethernet count as free to download on; a VPN or an unknown link may be mobile data. */
export async function connection(): Promise<Connection> {
  try {
    const n = await Network.getNetworkStateAsync();
    if (!n.isConnected || n.isInternetReachable === false) return 'offline';
    const free = n.type === Network.NetworkStateType.WIFI || n.type === Network.NetworkStateType.ETHERNET;
    return free ? 'wifi' : 'cellular';
  } catch {
    return 'cellular';
  }
}
