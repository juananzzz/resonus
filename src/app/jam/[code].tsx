/** Where an invite lands (`resonus://jam/<code>`): Home, with the code in the sheet. */
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { readCode } from '@/lib/jam';
import { useJamSheet } from '@/store/jamSheet';

export default function JamLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  useEffect(() => {
    // The sheet lives in the root layout, so it outlasts this screen.
    useJamSheet.getState().open('join', readCode(code ?? '') ?? '');
  }, [code]);
  return <Redirect href="/(tabs)" />;
}
