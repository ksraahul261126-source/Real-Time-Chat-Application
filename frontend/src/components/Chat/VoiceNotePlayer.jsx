import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, MoreVertical, Trash2, Download } from 'lucide-react';
import styles from './VoiceNotePlayer.module.css';

const formatTime = (timeInSeconds) => {
  if (isNaN(timeInSeconds) || !isFinite(timeInSeconds)) return '0:00';
  const mins = Math.floor(timeInSeconds / 60);
  const secs = Math.floor(timeInSeconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

const VoiceNotePlayer = ({ src, onDelete, isSent }) => {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleLoadedMetadata = () => {
      setDuration(audio.duration);
    };

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [src]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowMenu(false);
      }
    };
    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showMenu]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  const handleSeek = (e) => {
    const time = Number(e.target.value);
    if (audioRef.current && isFinite(time)) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  const changeSpeed = () => {
    const rates = [1, 1.5, 2];
    const nextIndex = (rates.indexOf(playbackRate) + 1) % rates.length;
    const nextRate = rates[nextIndex];
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
    setPlaybackRate(nextRate);
  };

  return (
    <div className={styles.playerContainer}>
      <audio ref={audioRef} src={src} preload="metadata" />

      {/* Play/Pause Button */}
      <button 
        type="button" 
        className={styles.playBtn} 
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pause' : 'Play'}
      >
        {isPlaying ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: 2 }} />}
      </button>

      {/* Progress Bar & Time */}
      <div className={styles.progressArea}>
        <input
          type="range"
          min="0"
          max={duration || 0}
          step="0.1"
          value={currentTime}
          onChange={handleSeek}
          className={styles.slider}
        />
        <div className={styles.timeInfo}>
          <span>{formatTime(currentTime)} / {formatTime(duration)}</span>
        </div>
      </div>

      {/* Speed Button */}
      <button 
        type="button" 
        className={styles.speedBtn} 
        onClick={changeSpeed}
        title="Change Playback Speed"
      >
        {playbackRate}x
      </button>

      {/* 3-Dot Menu */}
      <div className={styles.menuWrapper} ref={menuRef}>
        <button 
          type="button" 
          className={styles.dotsBtn} 
          onClick={() => setShowMenu(prev => !prev)}
          title="More options"
        >
          <MoreVertical size={18} />
        </button>

        {showMenu && (
          <div className={styles.dropdownMenu}>
            {onDelete && (
              <button 
                type="button" 
                className={styles.menuItemDelete} 
                onClick={() => {
                  setShowMenu(false);
                  onDelete();
                }}
              >
                <Trash2 size={15} />
                <span>Delete voice note</span>
              </button>
            )}
            <a 
              href={src} 
              download 
              className={styles.menuItem}
              onClick={() => setShowMenu(false)}
              target="_blank" 
              rel="noopener noreferrer"
            >
              <Download size={15} />
              <span>Download</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
};

export default VoiceNotePlayer;
