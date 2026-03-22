import os
import traceback
from datetime import datetime
from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_socketio import SocketIO, emit
from logic_engine import simulate, parse_prompt

app = Flask(__name__)

# 1. Enable CORS for the Flask app
# Allows your Vercel frontend to talk to this Render backend
CORS(app, resources={r"/*": {"origins": "*"}})

# 2. Initialize SocketIO with eventlet
# Crucial for real-time performance on Render
socketio = SocketIO(
    app, 
    cors_allowed_origins="*", 
    async_mode='eventlet'
)

# ---------------------------------------------------------------------------
# In-memory store for latest live fan data from ESP32
# ---------------------------------------------------------------------------
latest_fan_data = {
    "rpm": 0,
    "temp": 0.0,
    "status": "OFFLINE",
    "last_updated": None
}

# ---------------------------------------------------------------------------
# REST Endpoints
# ---------------------------------------------------------------------------

@app.route('/simulate', methods=['POST'])
def rest_simulate():
    data = request.json
    voltage = float(data.get('voltage', 12))
    temp = float(data.get('temp', 45))
    result = simulate(voltage, temp)
    return jsonify(result)

@app.route('/ask', methods=['POST'])
def rest_ask():
    data = request.json
    prompt_text = data.get('prompt', '')
    response = parse_prompt(prompt_text)
    return jsonify(response)

@app.route('/fan-data', methods=['POST'])
def receive_fan_data():
    """Receive live fan data from ESP32 and broadcast to frontend."""
    data = request.json
    
    # We only update the core fields: RPM, Temperature, and Status
    latest_fan_data.update({
        "rpm": data.get("rpm", 0),
        "temp": data.get("temp", 0.0),
        "status": data.get("status", "UNKNOWN"),
        "last_updated": datetime.now().isoformat()
    })
    
    # Print to Render logs for debugging
    print(f'[LIVE] Fan Update: {latest_fan_data["rpm"]} RPM | {latest_fan_data["temp"]}°C')
    
    # Broadcast the data to every phone/laptop connected to the site
    socketio.emit('live_fan_data', latest_fan_data)
    
    return jsonify({"message": "OK"}), 200

@app.route('/fan-data', methods=['GET'])
def get_fan_data():
    """Frontend polling fallback for live fan data."""
    return jsonify(latest_fan_data)

# ---------------------------------------------------------------------------
# WebSocket Events
# ---------------------------------------------------------------------------

@socketio.on('connect')
def handle_connect():
    print('[WS] Client connected!')

@socketio.on('disconnect')
def handle_disconnect():
    print('[WS] Client disconnected.')

@socketio.on('simulate_data')
def handle_simulation_event(data):
    try:
        voltage = float(data.get('voltage', 12))
        temp = float(data.get('temp', 45))
        result = simulate(voltage, temp)
        emit('simulation_result', result)
    except Exception as e:
        print(f'[WS] ERROR: {e}')
        emit('simulation_result', simulate(12, 45))

@socketio.on('ask_question')
def handle_ask_question(data):
    try:
        prompt_text = data.get('prompt', '')
        response = parse_prompt(prompt_text)

        emit('simulation_result', response['simulation_result'])
        emit('ai_response', {
            'explanation': response['ai_explanation'],
            'parsed_params': response['parsed_params'],
        })
    except Exception as e:
        traceback.print_exc()
        fallback = simulate(12, 45)
        emit('simulation_result', fallback)
        emit('ai_response', {
            'explanation': f'Error: {str(e)}',
            'parsed_params': {'voltage': 12, 'temp': 45},
        })

# ---------------------------------------------------------------------------
# Execution Logic
# ---------------------------------------------------------------------------

if __name__ == '__main__':
    # Render provides the PORT variable; default to 5000 for your local laptop
    port = int(os.environ.get("PORT", 5000))
    
    # Run the server
    socketio.run(app, host='0.0.0.0', port=port, debug=False)