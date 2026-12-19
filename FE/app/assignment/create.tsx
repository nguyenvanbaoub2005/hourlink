import { Stack } from 'expo-router';
import CreateAssignmentScreen from '@screens/assignment/CreateAssignmentScreen';

export default function CreateAssignmentRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <CreateAssignmentScreen />
    </>
  );
}
