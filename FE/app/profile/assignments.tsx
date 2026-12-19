import { Stack } from 'expo-router';
import AssignmentsScreen from '@screens/assignment/AssignmentsScreen';

export default function AssignmentsRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AssignmentsScreen />
    </>
  );
}
