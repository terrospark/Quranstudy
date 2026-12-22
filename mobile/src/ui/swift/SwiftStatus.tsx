import { errorText } from '../../api/errorText';
import { ContentUnavailableView, ProgressView } from '@expo/ui/swift-ui';
import { accessibilityLabel } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { SwiftButton } from './SwiftButton';

/** The system's indeterminate spinner, named for VoiceOver. */
export function SwiftLoading({ label }: { label: string }) {
  return <ProgressView modifiers={[accessibilityLabel(label)]} />;
}

/** A failure as the system's unavailable-content view, with the same message ErrorCard shows. */
export function SwiftError({ error, onRetry, message }: { error: Error; onRetry: () => void; message?: string }) {
  return (
    <ContentUnavailableView
      title={copy.errorTitle}
      systemImage="exclamationmark.triangle"
      description={message ?? errorText(error)}
      actions={<SwiftButton label={copy.retry} variant="tinted" onPress={onRetry} />}
    />
  );
}
