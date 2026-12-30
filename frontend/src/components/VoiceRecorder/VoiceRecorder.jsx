import React, { useContext } from 'react';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { Mic, Square, Trash2, Send } from 'lucide-react';
import axios from 'axios';
import { NotificationContext } from '../../context/NotificationContext';
import styles from './VoiceRecorder.module.css';

const formatDuration = (seconds) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

export const VoiceRecorder = ({ onAudioUploaded, token }) => {
  const { showNotification } = useContext(NotificationContext);
  const {
    isRecording,
    recordingTime,
    audioBlob,
    audioUrl,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useVoiceRecorder();

  // Convert Blob into FormData and send to backend API
  const handleSendAudio = async () => {
    if (!audioBlob) return;

    try {
      const formData = new FormData();
      // Append audio blob with a filename and correct extension (.webm or .ogg)
      const extension = audioBlob.type.includes('webm') ? 'webm' : 'ogg';
      formData.append('audioFile', audioBlob, `voice-note-${Date.now()}.${extension}`);

      // Send to backend endpoint
      const response = await axios.post('http://localhost:3000/api/messages/upload-audio', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Authorization: `Bearer ${token}`,
        },
      });

      const { url } = response.data;
      
      // Pass the returned audio file URL back to the parent chat component to send
      if (onAudioUploaded) {
        onAudioUploaded(url, formatDuration(recordingTime));
      }

      // Reset recorder state after successful upload
      cancelRecording();
    } catch (error) {
      console.error('Failed to upload voice note:', error);
      showNotification({ title: 'Upload Failed', message: 'Failed to upload voice note. Please try again.', type: 'error' });
    }
  };

  return (
    <div className={styles.recorderContainer}>
      {/* State 1: Active Recording Indicator & Stop Button */}
      {isRecording && (
        <div className={styles.recordingState}>
          <div className={styles.blinkingIndicator}>
            <span className={styles.redDot} />
            <span className={styles.recordingText}>Recording...</span>
          </div>
          <span className={styles.timer}>{formatDuration(recordingTime)}</span>
          <button
            type="button"
            className={styles.stopBtn}
            onClick={stopRecording}
            title="Stop Recording"
          >
            <Square size={20} />
          </button>
        </div>
      )}

      {/* State 2: Preview Audio Before Sending */}
      {!isRecording && audioUrl && (
        <div className={styles.previewState}>
          <button
            type="button"
            className={styles.discardBtn}
            onClick={cancelRecording}
            title="Discard Voice Note"
          >
            <Trash2 size={20} />
          </button>
          
          <audio src={audioUrl} controls className={styles.audioPlayer} />
          
          <button
            type="button"
            className={styles.sendBtn}
            onClick={handleSendAudio}
            title="Send Voice Note"
          >
            <Send size={20} />
          </button>
        </div>
      )}

      {/* State 3: Initial Start Recording Button */}
      {!isRecording && !audioUrl && (
        <button
          type="button"
          className={styles.micBtn}
          onClick={startRecording}
          title="Record Voice Note"
        >
          <Mic size={24} />
        </button>
      )}
    </div>
  );
};

export default VoiceRecorder;
