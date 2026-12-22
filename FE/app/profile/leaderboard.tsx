import { Stack } from 'expo-router';
import LeaderboardScreen from '@screens/gamification/LeaderboardScreen';

export default function LeaderboardRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <LeaderboardScreen />
    </>
  );
}
