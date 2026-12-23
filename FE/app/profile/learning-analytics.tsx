import { Stack } from 'expo-router';
import LearningAnalyticsScreen from '@screens/assignment/LearningAnalyticsScreen';

export default function LearningAnalyticsRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <LearningAnalyticsScreen />
    </>
  );
}
