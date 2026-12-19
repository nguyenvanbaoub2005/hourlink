import { Stack } from 'expo-router';
import AssignmentDetailScreen from '@screens/assignment/AssignmentDetailScreen';

export default function AssignmentDetailRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AssignmentDetailScreen />
    </>
  );
}
