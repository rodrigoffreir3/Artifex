import os
import sys
import zipfile
try:
    from brain.simulation_gateway import db, app, Component, Project
except ImportError:
    from simulation_gateway import db, app, Component, Project
from models import User

# Mapeia nomes curtos criados por seed_lab.py para os nomes curados,
# evitando duplicatas na restauracao incremental do catalogo.
_LEGACY_NAME_ALIASES = {
    "LED Vermelho": "LED Vermelho 5mm",
    "Protoboard": "Protoboard Completa",
    "LDR": "LDR (Fotoresistor)",
    "DHT11": "DHT11 (Temp & Umidade)",
}

# Catálogo Curado Premium (54 componentes: placas, shields, sensores, atuadores e passivos)
CURATED_ITEMS = [
        # === PLACAS E MICROCONTROLADORES ===
        {
            "name": "Arduino Uno R3",
            "category": "board",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "chip": "ATmega328P", "pins": 14},
            "svg_file": None, # Usa o SVG nativo na raiz de public/
            "image_url": "/arduino_uno.svg",
            "footprint": {"width_mm": 68.6, "height_mm": 53.4, "depth_mm": 13.5, "mount_holes": [{"x": 13.9, "y": 2.5}, {"x": 66.0, "y": 7.6}, {"x": 66.0, "y": 35.5}, {"x": 15.2, "y": 50.8}], "hole_diameter_mm": 3.2}
        },
        {
            "name": "Arduino Nano",
            "category": "board",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "chip": "ATmega328P", "pins": 14},
            "svg_file": "Arduino Nano3_breadboard.svg",
            "footprint": {"width_mm": 45.0, "height_mm": 18.0, "depth_mm": 8.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Arduino Mega 2560",
            "category": "board",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "chip": "ATmega2560", "pins": 54},
            "svg_file": "Arduino_MEGA_2560-Rev3_breadboard.svg",
            "footprint": {"width_mm": 101.6, "height_mm": 53.3, "depth_mm": 14.0, "mount_holes": [{"x": 14.0, "y": 2.5}, {"x": 66.0, "y": 7.6}], "hole_diameter_mm": 3.2}
        },
        {
            "name": "Arduino Leonardo",
            "category": "board",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "chip": "ATmega32U4", "pins": 20},
            "svg_file": "Arduino_Leonardo_Rev3_breadboard.svg",
            "footprint": {"width_mm": 68.6, "height_mm": 53.4, "depth_mm": 13.5, "mount_holes": [], "hole_diameter_mm": 3.2}
        },
        {
            "name": "Arduino Micro",
            "category": "board",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "chip": "ATmega32U4", "pins": 20},
            "svg_file": "Arduino_Micro_Rev03_breadboard.svg",
            "footprint": {"width_mm": 48.0, "height_mm": 18.0, "depth_mm": 8.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Arduino Pro Mini",
            "category": "board",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "chip": "ATmega328P", "pins": 14},
            "svg_file": "Arduino-Pro-Mini-v13_breadboard.svg",
            "footprint": {"width_mm": 33.0, "height_mm": 18.0, "depth_mm": 5.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Arduino DUE",
            "category": "board",
            "spec_sheet": {"vcc": 3.3, "logic": 3.3, "chip": "SAM3X8E", "pins": 54},
            "svg_file": "Arduino_DUE_V02b_breadboard.svg",
            "footprint": {"width_mm": 101.6, "height_mm": 53.3, "depth_mm": 14.0, "mount_holes": [], "hole_diameter_mm": 3.2}
        },
        {
            "name": "Raspberry Pi 4",
            "category": "board",
            "spec_sheet": {"vcc": 5.0, "logic": 3.3, "chip": "BCM2711", "pins": 40},
            "svg_file": None,
            "image_url": "/raspberry_pi_4.svg",
            "footprint": {"width_mm": 85.0, "height_mm": 56.0, "depth_mm": 17.0, "mount_holes": [{"x": 3.5, "y": 3.5}, {"x": 61.5, "y": 3.5}, {"x": 3.5, "y": 52.5}, {"x": 61.5, "y": 52.5}], "hole_diameter_mm": 2.7}
        },
        {
            "name": "LilyPad Arduino USB",
            "category": "board",
            "spec_sheet": {"vcc": 3.3, "logic": 3.3, "chip": "ATmega32U4", "pins": 14},
            "svg_file": "LilyPad_Arduino_USB_breadboard.svg",
            "footprint": {"width_mm": 50.0, "height_mm": 50.0, "depth_mm": 4.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Teensy 3.1",
            "category": "board",
            "spec_sheet": {"vcc": 3.3, "logic": 3.3, "chip": "MK20DX256", "pins": 34},
            "svg_file": "teensy_3.1_breadboard.svg",
            "footprint": {"width_mm": 35.0, "height_mm": 18.0, "depth_mm": 5.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },

        # === SHIELDS E EXPANSÕES ===
        {
            "name": "Arduino Motor Shield R3",
            "category": "board",
            "spec_sheet": {"vcc": 12.0, "logic": 5.0, "driver": "L298P", "pins": 14},
            "svg_file": "Arduino_Motor_Shield_rev3_breadboard.svg",
            "footprint": {"width_mm": 68.6, "height_mm": 53.4, "depth_mm": 12.0, "mount_holes": [], "hole_diameter_mm": 3.2}
        },
        {
            "name": "Arduino Sensor Shield v5",
            "category": "board",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "expansion_shield"},
            "svg_file": "Arduino-Sensor-Shield-v5_1_breadboard.svg",
            "footprint": {"width_mm": 68.6, "height_mm": 53.4, "depth_mm": 10.0, "mount_holes": [], "hole_diameter_mm": 3.2}
        },
        {
            "name": "Joystick Shield",
            "category": "board",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "gamepad_shield"},
            "svg_file": "Joystick_Shield-v14_breadboard.svg",
            "footprint": {"width_mm": 68.6, "height_mm": 53.4, "depth_mm": 20.0, "mount_holes": [], "hole_diameter_mm": 3.2}
        },
        {
            "name": "Color LCD Shield",
            "category": "actuator",
            "spec_sheet": {"vcc": 5.0, "logic": 3.3, "type": "display_shield"},
            "svg_file": "Color-LCD-Shield-v14_breadboard.svg",
            "footprint": {"width_mm": 68.6, "height_mm": 53.4, "depth_mm": 15.0, "mount_holes": [], "hole_diameter_mm": 3.2}
        },
        {
            "name": "ProtoShield v2.5",
            "category": "board",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "prototyping_shield"},
            "svg_file": "ProtoShield-v25_breadboard.svg",
            "footprint": {"width_mm": 68.6, "height_mm": 53.4, "depth_mm": 10.0, "mount_holes": [], "hole_diameter_mm": 3.2}
        },
        {
            "name": "MP3 Player Shield",
            "category": "actuator",
            "spec_sheet": {"vcc": 5.0, "logic": 3.3, "chip": "VS1053B"},
            "svg_file": "MP3 Shield-v13_breadboard.svg",
            "footprint": {"width_mm": 68.6, "height_mm": 53.4, "depth_mm": 12.0, "mount_holes": [], "hole_diameter_mm": 3.2}
        },
        {
            "name": "GPS Shield",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 3.3, "chip": "EM-406A"},
            "svg_file": "GPSShield-v15_breadboard.svg",
            "footprint": {"width_mm": 68.6, "height_mm": 53.4, "depth_mm": 12.0, "mount_holes": [], "hole_diameter_mm": 3.2}
        },

        # === SENSORES ===
        {
            "name": "Sensor Ultrassônico HC-SR04",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "distance", "pins": 4},
            "svg_file": None,
            "image_url": "/sensor_ultrassonico_hc_sr04.svg",
            "footprint": {"width_mm": 45.0, "height_mm": 20.0, "depth_mm": 15.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Sensor PIR HC-SR501",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "digital", "pins": 3},
            "svg_file": None,
            "image_url": "/sensor_pir_hc_sr501.svg",
            "footprint": {"width_mm": 32.0, "height_mm": 24.0, "depth_mm": 18.0, "mount_holes": [{"x": 4.0, "y": 4.0}, {"x": 28.0, "y": 20.0}], "hole_diameter_mm": 2.0}
        },
        {
            "name": "LDR (Fotoresistor)",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "analog", "pins": 2},
            "svg_file": None,
            "image_url": "/ldr.svg",
            "footprint": {"width_mm": 5.0, "height_mm": 5.0, "depth_mm": 4.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "DHT11 (Temp & Umidade)",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "analog", "pins": 3},
            "svg_file": None,
            "image_url": "/dht11.svg",
            "footprint": {"width_mm": 15.5, "height_mm": 12.0, "depth_mm": 5.5, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Sensor de Temperatura DS18B20",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "onewire", "pins": 3},
            "svg_file": "DS18B20_breadboard.svg",
            "footprint": {"width_mm": 5.0, "height_mm": 5.0, "depth_mm": 8.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Sensor de Umidade SHT15",
            "category": "sensor",
            "spec_sheet": {"vcc": 3.3, "logic": 3.3, "type": "humidity", "pins": 4},
            "svg_file": "Humidity_Sensor_SHT15_breadboard.svg",
            "footprint": {"width_mm": 12.0, "height_mm": 10.0, "depth_mm": 4.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Sensor de Cor ADJD-S311",
            "category": "sensor",
            "spec_sheet": {"vcc": 3.3, "logic": 3.3, "type": "i2c", "pins": 6},
            "svg_file": "Color_Sensor_Breakout_ADJD_S311_breadboard.svg",
            "footprint": {"width_mm": 20.0, "height_mm": 15.0, "depth_mm": 5.0, "mount_holes": [], "hole_diameter_mm": 2.0}
        },
        {
            "name": "Sensor de Gás MQ Breakout",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "gas_analog", "pins": 4},
            "svg_file": "Gas_Sensor_Breakout-v12_breadboard.svg",
            "footprint": {"width_mm": 25.0, "height_mm": 20.0, "depth_mm": 15.0, "mount_holes": [], "hole_diameter_mm": 2.5}
        },
        {
            "name": "Sensor de Corrente ACS712",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "current_hall", "pins": 3},
            "svg_file": "ACS712 Low Current Sensor Board v12_breadboard.svg",
            "footprint": {"width_mm": 31.0, "height_mm": 13.0, "depth_mm": 12.0, "mount_holes": [], "hole_diameter_mm": 2.0}
        },
        {
            "name": "Sensor de Umidade do Solo Chirp",
            "category": "sensor",
            "spec_sheet": {"vcc": 3.3, "logic": 3.3, "type": "capacitive_soil", "pins": 4},
            "svg_file": "ChirpSoilMoistureSensor_v2-7-3_5e0f232f847b53721953b7dbd6838518_9_breadboard.svg",
            "footprint": {"width_mm": 60.0, "height_mm": 15.0, "depth_mm": 4.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Módulo Relógio RTC DS1307",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "i2c_rtc", "pins": 5},
            "svg_file": "Real_Time_Clock_Module___DS1307_RTC_Brea.svg",
            "footprint": {"width_mm": 27.0, "height_mm": 28.0, "depth_mm": 8.0, "mount_holes": [], "hole_diameter_mm": 2.0}
        },
        {
            "name": "Transceptor RF NRF24L01",
            "category": "sensor",
            "spec_sheet": {"vcc": 3.3, "logic": 3.3, "type": "spi_rf", "pins": 8},
            "svg_file": "NRF24L01_fix_breadboard.svg",
            "footprint": {"width_mm": 29.0, "height_mm": 15.0, "depth_mm": 8.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Receptor Infravermelho TSOP312",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "ir_receiver", "pins": 3},
            "svg_file": "tsop312_breadboard.svg",
            "footprint": {"width_mm": 6.0, "height_mm": 6.0, "depth_mm": 8.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Sensor de Pressão BMP085",
            "category": "sensor",
            "spec_sheet": {"vcc": 3.3, "logic": 3.3, "type": "i2c_barometer", "pins": 4},
            "svg_file": "sparkfun-sensors_bmp085_breadboard.svg",
            "footprint": {"width_mm": 15.0, "height_mm": 15.0, "depth_mm": 3.0, "mount_holes": [], "hole_diameter_mm": 2.0}
        },

        # === ATUADORES ===
        {
            "name": "Micro Servo SG90",
            "category": "actuator",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "pwm", "pins": 3},
            "svg_file": None,
            "image_url": "/micro_servo_sg90.svg",
            "footprint": {"width_mm": 22.8, "height_mm": 12.2, "depth_mm": 32.5, "mount_holes": [{"x": 2.5, "y": 6.1}, {"x": 20.3, "y": 6.1}], "hole_diameter_mm": 2.0}
        },
        {
            "name": "Servo Dagu 9g Pan & Tilt",
            "category": "actuator",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "pwm_pantilt", "pins": 6},
            "svg_file": "Dagu_DGServo_9g_Pan_and_tilt_breadboard.svg",
            "footprint": {"width_mm": 40.0, "height_mm": 35.0, "depth_mm": 40.0, "mount_holes": [], "hole_diameter_mm": 2.5}
        },
        {
            "name": "Motor DC",
            "category": "actuator",
            "spec_sheet": {"vcc": 6.0, "logic": 5.0, "type": "bipolar", "pins": 2},
            "svg_file": None,
            "image_url": "/motor_dc.svg",
            "footprint": {"width_mm": 20.0, "height_mm": 15.0, "depth_mm": 25.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Driver Motor Duplo VNH2SP30",
            "category": "actuator",
            "spec_sheet": {"vcc": 12.0, "logic": 5.0, "type": "h_bridge", "max_current_a": 30.0},
            "svg_file": "Dual_VNH2SP30_Motor_Driver_breadboard.svg",
            "footprint": {"width_mm": 55.0, "height_mm": 28.0, "depth_mm": 15.0, "mount_holes": [], "hole_diameter_mm": 3.0}
        },
        {
            "name": "LED Vermelho 5mm",
            "category": "actuator",
            "spec_sheet": {"vcc": 2.0, "logic": 5.0, "color": "red", "pins": 2},
            "svg_file": None,
            "image_url": "/led_vermelho.svg",
            "footprint": {"width_mm": 5.0, "height_mm": 5.0, "depth_mm": 8.6, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "LED Vermelho 3mm",
            "category": "actuator",
            "spec_sheet": {"vcc": 2.0, "logic": 5.0, "color": "red", "pins": 2},
            "svg_file": "LED-3mm-red-leg.svg",
            "footprint": {"width_mm": 3.0, "height_mm": 3.0, "depth_mm": 6.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "LED Bicolor RG",
            "category": "actuator",
            "spec_sheet": {"vcc": 2.2, "logic": 5.0, "color": "red_green", "pins": 3},
            "svg_file": "DUO_LED_RG_breadboard.svg",
            "footprint": {"width_mm": 5.0, "height_mm": 5.0, "depth_mm": 8.6, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "LED RGB Prolight",
            "category": "actuator",
            "spec_sheet": {"vcc": 3.2, "logic": 5.0, "color": "rgb", "pins": 4},
            "svg_file": "LED_Prolight_RGB.svg",
            "footprint": {"width_mm": 8.0, "height_mm": 8.0, "depth_mm": 6.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "LED Endereçável WS2812B",
            "category": "actuator",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "color": "rgb_neopixel", "pins": 4},
            "svg_file": "ws2812b_breadboard.svg",
            "footprint": {"width_mm": 5.0, "height_mm": 5.0, "depth_mm": 2.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Matriz de LED 8x8 Kingbright",
            "category": "actuator",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "led_matrix_8x8"},
            "svg_file": "LED_Matrix_Kingbright_TX07-11.svg",
            "footprint": {"width_mm": 38.0, "height_mm": 38.0, "depth_mm": 10.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Buzzer Sonoro Piezo",
            "category": "actuator",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "piezo_buzzer", "pins": 2},
            "svg_file": "Buzzer-v15_breadboard.svg",
            "footprint": {"width_mm": 12.0, "height_mm": 12.0, "depth_mm": 9.5, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Módulo Relé DIP D31A",
            "category": "actuator",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "relay_1ch", "pins": 4},
            "svg_file": "DIP_Relay_D31A_14fadb0_002.svg",
            "footprint": {"width_mm": 19.0, "height_mm": 10.0, "depth_mm": 15.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Relé Automotivo NVF4-2",
            "category": "actuator",
            "spec_sheet": {"vcc": 12.0, "logic": 12.0, "type": "heavy_relay", "pins": 5},
            "svg_file": "NVF4-2_carrelay.svg",
            "footprint": {"width_mm": 28.0, "height_mm": 28.0, "depth_mm": 25.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Display Gráfico GLCD 128x64",
            "category": "actuator",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "glcd_display", "pins": 20},
            "svg_file": "GLCD_128x64.svg",
            "footprint": {"width_mm": 93.0, "height_mm": 70.0, "depth_mm": 12.0, "mount_holes": [], "hole_diameter_mm": 3.0}
        },
        {
            "name": "Motor de Vibração Lilypad",
            "category": "actuator",
            "spec_sheet": {"vcc": 3.3, "logic": 3.3, "type": "vibration_motor", "pins": 2},
            "svg_file": "Lilypad_Vibe_Motor.svg",
            "footprint": {"width_mm": 20.0, "height_mm": 20.0, "depth_mm": 4.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },

        # === PASSIVOS E INTERRUPTORES ===
        {
            "name": "Protoboard Completa",
            "category": "default",
            "spec_sheet": {"vcc": 0.0, "logic": 0.0, "pins": 0},
            "svg_file": None,
            "image_url": "/protoboard.svg",
            "footprint": {"width_mm": 165.0, "height_mm": 55.0, "depth_mm": 8.5, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Mini Protoboard",
            "category": "default",
            "spec_sheet": {"vcc": 0.0, "logic": 0.0, "pins": 0},
            "svg_file": "tinyBreadboard.svg",
            "footprint": {"width_mm": 45.0, "height_mm": 35.0, "depth_mm": 8.5, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Chave Tactil Cherry MX",
            "category": "default",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "button", "pins": 2},
            "svg_file": "Cherry-MX-Keyswitch_breadboard.svg",
            "footprint": {"width_mm": 15.0, "height_mm": 15.0, "depth_mm": 12.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Trimpot 3mm",
            "category": "default",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "potentiometer", "pins": 3},
            "svg_file": "sparkfun-electromechanical_trimpot-3mm_breadboard.svg",
            "footprint": {"width_mm": 9.5, "height_mm": 9.5, "depth_mm": 10.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Bateria 9V com Suporte",
            "category": "default",
            "spec_sheet": {"vcc": 9.0, "logic": 0.0, "type": "power_source", "pins": 2},
            "svg_file": "Battery_block_9V85_leg.svg",
            "footprint": {"width_mm": 55.0, "height_mm": 30.0, "depth_mm": 20.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Suporte Bateria Moeda LilyPad",
            "category": "default",
            "spec_sheet": {"vcc": 3.0, "logic": 0.0, "type": "cr2032_holder", "pins": 2},
            "svg_file": "LilyPad Coincell-Battery-v17_breadboard.svg",
            "footprint": {"width_mm": 28.0, "height_mm": 28.0, "depth_mm": 6.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Chave Tilt (Sensor de Inclinação)",
            "category": "sensor",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "tilt_switch", "pins": 2},
            "svg_file": "tilt-switch_breadboard.svg",
            "footprint": {"width_mm": 10.0, "height_mm": 5.0, "depth_mm": 12.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        },
        {
            "name": "Módulo Step-Up 5V NCP1400",
            "category": "default",
            "spec_sheet": {"vcc": 5.0, "logic": 5.0, "type": "boost_converter"},
            "svg_file": "NCP1400_5V_Step-Up_v11_breadboard.svg",
            "footprint": {"width_mm": 20.0, "height_mm": 12.0, "depth_mm": 5.0, "mount_holes": [], "hole_diameter_mm": 0.0}
        }
]


def _resolve_catalog_items(public_parts_dir=None, zip_path=None):
    """Resolve image_url usando SVGs ja presentes em frontend/public/parts/ (ou extraindo do zip se existir)."""
    if public_parts_dir is None:
        public_parts_dir = os.path.abspath(
            os.path.join(os.path.dirname(__file__), "..", "frontend", "public", "parts")
        )
    os.makedirs(public_parts_dir, exist_ok=True)

    resolved = [dict(item) for item in CURATED_ITEMS]
    zip_names = {}
    zip_handle = None

    if zip_path and os.path.isfile(zip_path):
        zip_handle = zipfile.ZipFile(zip_path, "r")
        zip_names = {os.path.basename(f): f for f in zip_handle.namelist()}

    try:
        for item in resolved:
            svg_file = item.get("svg_file")
            if not svg_file:
                continue
            dest_file_path = os.path.join(public_parts_dir, svg_file)
            if os.path.isfile(dest_file_path):
                item["image_url"] = f"/parts/{svg_file}"
            elif zip_handle is not None and svg_file in zip_names:
                with zip_handle.open(zip_names[svg_file]) as source, open(dest_file_path, "wb") as target:
                    target.write(source.read())
                item["image_url"] = f"/parts/{svg_file}"
            else:
                print(f"⚠️ Aviso: SVG {svg_file} não encontrado em {public_parts_dir}.")
    finally:
        if zip_handle is not None:
            zip_handle.close()

    return resolved


def sync_curated_catalog(public_parts_dir=None, zip_path=None):
    """
    Insere incrementalmente os 54 componentes curados sem apagar usuários nem projetos.
    Idempotente: normaliza nomes curtos legados de seed_lab.py e insere apenas o que falta.
    Retorna dict com contadores {'inserted', 'updated', 'total'}.
    """
    items = _resolve_catalog_items(public_parts_dir=public_parts_dir, zip_path=zip_path)
    inserted = 0
    updated = 0

    with app.app_context():
        db.create_all()
        existing_components = db.session.query(Component).all()
        by_name = {c.name: c for c in existing_components}

        # Normaliza nomes curtos do seed_lab.py in-place (sem duplicar registros)
        for legacy_name, curated_name in _LEGACY_NAME_ALIASES.items():
            if legacy_name in by_name and curated_name not in by_name:
                comp = by_name.pop(legacy_name)
                comp.name = curated_name
                by_name[curated_name] = comp
                updated += 1

        for item in items:
            existing = by_name.get(item["name"])
            if existing is None:
                db.session.add(
                    Component(
                        name=item["name"],
                        category=item["category"],
                        spec_sheet=item["spec_sheet"],
                        image_url=item.get("image_url"),
                        footprint=item.get("footprint"),
                    )
                )
                inserted += 1
            else:
                changed = False
                if not existing.image_url and item.get("image_url"):
                    existing.image_url = item["image_url"]
                    changed = True
                if not existing.footprint and item.get("footprint"):
                    existing.footprint = item["footprint"]
                    changed = True
                if changed:
                    updated += 1

        db.session.commit()
        total = db.session.query(Component).count()

    print(f"[OK] Catálogo sincronizado: +{inserted} inseridos, {updated} atualizados, {total} total.")
    return {"inserted": inserted, "updated": updated, "total": total}


def seed_curated_database():
    """Reset destrutivo completo (apenas para dev local com --reset)."""
    zip_path = os.path.expanduser(r"~\Downloads\fritzing fritzing-parts develop svg-core_breadboard.zip")
    items = _resolve_catalog_items(zip_path=zip_path)

    with app.app_context():
        db.create_all()

        # Limpar registros anteriores
        Component.query.delete()
        Project.query.delete()
        User.query.delete()

        # Criar usuário admin padrão com senha hasheada com bcrypt
        import bcrypt
        hashed_password = bcrypt.hashpw("password123".encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
        admin_user = User(username="admin", password=hashed_password, email="admin@makerlab.local")
        db.session.add(admin_user)
        db.session.flush()

        comp_models = [
            Component(
                name=item["name"],
                category=item["category"],
                spec_sheet=item["spec_sheet"],
                image_url=item.get("image_url"),
                footprint=item.get("footprint")
            )
            for item in items
        ]
        db.session.add_all(comp_models)

        project = Project(
            name="Estúdio Inicial",
            description="Ambiente premium de simulação maker e robótica.",
            user_id=admin_user.id,
            board_type="Raspberry Pi 4",
            circuit_data={"nodes": [], "edges": []},
            code_content=(
                "# Artifex Studio - Script Inicial\n"
                "import RPi.GPIO as GPIO\n"
                "import time\n\n"
                "PINO_MOTOR_ESQ = 9\n"
                "PINO_MOTOR_DIR = 10\n\n"
                "print('Robô Online (Física Ativa)...')\n"
                "while True:\n"
                "    time.sleep(0.1)\n"
            )
        )
        project.id = 1
        db.session.add(project)

        db.session.commit()
        print(f"[OK] Sucesso: {len(comp_models)} componentes curados foram cadastrados no banco de dados!")


if __name__ == '__main__':
    if "--reset" in sys.argv:
        seed_curated_database()
    else:
        sync_curated_catalog()
