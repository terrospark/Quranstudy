import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { copy } from '../../../src/copy';
import { EmptyState } from '../../../src/ui/EmptyState';

/** Search itself arrives in a later update; the field is already the system's. */
export default function Search() {
  const [query, setQuery] = useState('');
  return (
    <>
      <Stack.Title large>{copy.search}</Stack.Title>
      <Stack.SearchBar
        placeholder={copy.searchPlaceholder}
        placement='automatic'
        onChangeText={(e) => setQuery(e.nativeEvent.text)}
      />
      <ScrollView contentInsetAdjustmentBehavior='automatic'>
        <EmptyState
          title={query.trim() ? copy.emptySearchTitle(query.trim()) : copy.emptySearchPrompt}
          message={query.trim() ? copy.emptySearchMessage : copy.emptySearchExamples}
        />
      </ScrollView>
    </>
  );
}
