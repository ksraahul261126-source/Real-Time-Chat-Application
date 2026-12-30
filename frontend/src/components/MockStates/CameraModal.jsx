import React, { useState, useRef, useEffect, useContext } from 'react';
import axios from 'axios';
import { X, Camera, Square, Check } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { NotificationContext } from '../../context/NotificationContext';
import styles from './CameraModal.module.css';

const CameraModal = ({ onClose, onConfirm, socket, selectedUser, stream: propStream }) => {
  const [stream, setStream] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [capturedMedia, setCapturedMedia] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  
  const videoRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const { currentUser, token } = useContext(AuthContext);
  const { showNotification } = useContext(NotificationContext);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        if (track.readyState === 'live') {
          track.stop();
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach(track => {
        if (track.readyState === 'live') {
          track.stop();
        }
      });
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    let active = true;
    
    if (propStream) {
      streamRef.current = propStream;
      setStream(propStream);
      if (videoRef.current) {
        videoRef.current.srcObject = propStream;
        videoRef.current.play().catch(e => console.warn("Video play error:", e));
      }
      return () => {
        active = false;
        // Do not call stopCamera() here! In React 18 StrictMode/HMR dev re-renders,
        // stopping tracks here kills the live camera feed and causes a permanent black box!
      };
    }
    
    const startStream = async () => {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (!active) {
          mediaStream.getTracks().forEach(track => track.stop());
          return;
        }
        streamRef.current = mediaStream;
        setStream(mediaStream);
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          videoRef.current.play().catch(e => console.warn("Video play error:", e));
        }
      } catch (err) {
        console.warn("Could not get video+audio, trying video only...", err);
        try {
          const videoOnlyStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          if (!active) {
            videoOnlyStream.getTracks().forEach(track => track.stop());
            return;
          }
          streamRef.current = videoOnlyStream;
          setStream(videoOnlyStream);
          if (videoRef.current) {
            videoRef.current.srcObject = videoOnlyStream;
            videoRef.current.play().catch(e => console.warn("Video play error:", e));
          }
        } catch (videoErr) {
          console.error("Error accessing media devices:", videoErr);
          showNotification({ title: 'Camera Error', message: 'Could not access camera/microphone. Please check permissions.', type: 'error' });
          onClose();
        }
      }
    };

    startStream();

    return () => {
      active = false;
      if (!propStream) {
        stopCamera();
      }
    };
  }, [propStream]);

  useEffect(() => {
    if (!capturedMedia && videoRef.current) {
      const activeStream = propStream || stream || streamRef.current;
      if (activeStream) {
        if (videoRef.current.srcObject !== activeStream) {
          videoRef.current.srcObject = activeStream;
        }
        videoRef.current.play().catch(e => console.warn("Video play error:", e));
      }
    }
  }, [capturedMedia, propStream, stream]);

  const takePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const video = videoRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    const dataUrl = canvas.toDataURL('image/png');
    setCapturedMedia({ type: 'image', dataUrl });
  };

  const startRecording = () => {
    if (!streamRef.current) {
      console.error("No active stream to record.");
      return;
    }
    chunksRef.current = [];

    const mimeTypes = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
      'video/mp4;codecs=avc1'
    ];
    
    let options = {};
    for (const type of mimeTypes) {
      if (MediaRecorder.isTypeSupported(type)) {
        options = { mimeType: type };
        break;
      }
    }

    try {
      const mediaRecorder = new MediaRecorder(streamRef.current, options);
      
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        const mime = chunksRef.current[0]?.type || options.mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        const url = URL.createObjectURL(blob);
        setCapturedMedia({ type: 'video', blob, url, mime });
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(200);
      setIsRecording(true);
    } catch (err) {
      console.error("Failed to start MediaRecorder:", err);
      showNotification({ title: 'Recording Error', message: 'Video recording is not supported or failed on this browser.', type: 'error' });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      try {
        mediaRecorderRef.current.stop();
      } catch (err) {
        console.error("Error stopping MediaRecorder:", err);
      }
      setIsRecording(false);
    }
  };

  const handleRetake = () => {
    if (capturedMedia?.url) {
      URL.revokeObjectURL(capturedMedia.url);
    }
    setCapturedMedia(null);
  };

  const handleConfirm = () => {
    if (!capturedMedia) return;
    stopCamera();
    if (onConfirm) {
      onConfirm(capturedMedia);
    } else {
      uploadAndSend();
    }
  };

  const uploadAndSend = async () => {
    if (!capturedMedia) return;
    setIsUploading(true);
    
    let file = null;
    if (capturedMedia.type === 'image') {
      const arr = capturedMedia.dataUrl.split(',');
      const mime = arr[0].match(/:(.*?);/)[1];
      const bstr = atob(arr[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      const blob = new Blob([u8arr], { type: mime });
      file = new File([blob], `photo_${Date.now()}.png`, { type: mime });
    } else {
      const ext = (capturedMedia.blob.type || capturedMedia.mime || '').includes('mp4') ? 'mp4' : 'webm';
      const mime = capturedMedia.blob.type || capturedMedia.mime || 'video/webm';
      file = new File([capturedMedia.blob], `video_${Date.now()}.${ext}`, { type: mime });
    }

    const formData = new FormData();
    formData.append('file', file);
    
    try {
      const res = await axios.post('http://localhost:3000/api/messages/upload', formData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (socket && selectedUser && currentUser) {
        socket.emit('send_message', {
          senderId: currentUser.id,
          receiverId: selectedUser.id,
          text: '',
          attachmentUrl: res.data.url,
          attachmentType: capturedMedia.type
        });
      }
      
      stopCamera();
      onClose();
    } catch (err) {
      console.error('Failed to send media', err);
      setIsUploading(false);
    }
  };

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalContent}>
        <div className={styles.header}>
          <h3>{capturedMedia ? 'Preview' : 'Camera'}</h3>
          <button className={styles.closeButton} onClick={() => { stopCamera(); onClose(); }} aria-label="Close Camera">
            <X size={24} />
          </button>
        </div>

        <div className={styles.cameraView}>
          {capturedMedia ? (
            capturedMedia.type === 'image' ? (
              <img src={capturedMedia.dataUrl} alt="Preview" className={styles.previewMedia} />
            ) : (
              <video src={capturedMedia.url} controls autoPlay className={styles.previewMedia} />
            )
          ) : (
            <video ref={videoRef} autoPlay playsInline muted className={styles.liveVideo} />
          )}
          <canvas ref={canvasRef} style={{ display: 'none' }} />
        </div>

        <div className={styles.controls}>
          {capturedMedia ? (
            <div className={styles.previewControls}>
              <button type="button" className={styles.secondaryButton} onClick={handleRetake}>
                Retake
              </button>
              <button type="button" className={styles.primaryButton} onClick={handleConfirm} disabled={isUploading}>
                <Check size={20} /> Confirm
              </button>
            </div>
          ) : (
            <div className={styles.captureControls}>
              <button type="button" className={styles.captureButton} onClick={takePhoto}>
                <Camera size={24} /> Take Photo
              </button>
              
              {isRecording ? (
                <button type="button" className={`${styles.captureButton} ${styles.recordingButton}`} onClick={stopRecording}>
                  <Square size={24} /> Stop Recording
                </button>
              ) : (
                <button type="button" className={styles.captureButton} onClick={startRecording}>
                  <div className={styles.recordDot} /> Record Video
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CameraModal;
