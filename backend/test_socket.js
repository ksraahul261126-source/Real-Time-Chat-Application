const { io } = require("socket.io-client");
const socket = io("http://localhost:3000");

socket.on("connect", () => {
  console.log("Connected to server!");
  
  const newMsg = {
    senderId: 1, // Assume user 1 exists
    receiverId: 2, // Assume user 2 exists
    text: "Hello from test script",
    attachmentUrl: null,
    attachmentType: null
  };
  
  socket.emit("send_message", newMsg);
});

socket.on("receive_message", (msg) => {
  console.log("Received back from server:", msg);
  process.exit(0);
});

setTimeout(() => {
  console.log("Timeout waiting for response");
  process.exit(1);
}, 5000);
