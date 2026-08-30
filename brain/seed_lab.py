import bcrypt
try:
    from brain.simulation_gateway import db, app, Component, Project
except ImportError:
    from simulation_gateway import db, app, Component, Project
from models import User

def seed_database():
    with app.app_context():
        db.create_all()

        # Limpa dados anteriores
        Component.query.delete()
        Project.query.delete()
        User.query.delete()

        # Cria usuário admin padrão com senha hasheada com bcrypt
        hashed_password = bcrypt.hashpw("password123".encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
        user = User(username="admin", password=hashed_password, email="admin@makerlab.local")
        db.session.add(user)
        db.session.flush() # Gera o ID do usuário

        # Catálogo
        components = [
            Component(
                name="Arduino Uno R3",
                category="board",
                spec_sheet={"vcc": 5.0, "logic": 5.0, "chip": "ATmega328P", "pins": 14},
                image_url="/arduino_uno.svg",
                footprint={
                    "width_mm": 68.6, "height_mm": 53.4, "depth_mm": 13.5,
                    "mount_holes": [{"x": 13.9, "y": 2.5}, {"x": 66.0, "y": 7.6}, {"x": 66.0, "y": 35.5}, {"x": 15.2, "y": 50.8}],
                    "hole_diameter_mm": 3.2
                }
            ),
            Component(
                name="Raspberry Pi 4",
                category="board",
                spec_sheet={"vcc": 5.0, "logic": 3.3, "chip": "BCM2711", "pins": 40},
                image_url="/raspberry_pi_4.svg",
                footprint={
                    "width_mm": 85.0, "height_mm": 56.0, "depth_mm": 17.0,
                    "mount_holes": [{"x": 3.5, "y": 3.5}, {"x": 61.5, "y": 3.5}, {"x": 3.5, "y": 52.5}, {"x": 61.5, "y": 52.5}],
                    "hole_diameter_mm": 2.7
                }
            ),
            Component(
                name="LED Vermelho",
                category="actuator",
                spec_sheet={"vcc": 2.0, "logic": 5.0, "color": "red", "pins": 2},
                image_url="/led_vermelho.svg",
                footprint={
                    "width_mm": 5.0, "height_mm": 5.0, "depth_mm": 8.6,
                    "mount_holes": [], "hole_diameter_mm": 0.0
                }
            ),
            Component(
                name="Sensor Ultrassônico HC-SR04",
                category="sensor",
                spec_sheet={"vcc": 5.0, "logic": 5.0, "type": "distance", "pins": 4},
                image_url="/sensor_ultrassonico_hc_sr04.svg",
                footprint={
                    "width_mm": 45.0, "height_mm": 20.0, "depth_mm": 15.0,
                    "mount_holes": [], "hole_diameter_mm": 0.0
                }
            ),
            Component(
                name="Micro Servo SG90",
                category="actuator",
                spec_sheet={"vcc": 5.0, "logic": 5.0, "type": "pwm", "pins": 3},
                image_url="/micro_servo_sg90.svg",
                footprint={
                    "width_mm": 22.8, "height_mm": 12.2, "depth_mm": 32.5,
                    "mount_holes": [{"x": 2.5, "y": 6.1}, {"x": 20.3, "y": 6.1}],
                    "hole_diameter_mm": 2.0
                }
            ),
            Component(
                name="Motor DC",
                category="actuator",
                spec_sheet={"vcc": 6.0, "logic": 5.0, "type": "bipolar", "pins": 2},
                image_url="/motor_dc.svg",
                footprint={
                    "width_mm": 20.0, "height_mm": 15.0, "depth_mm": 25.0,
                    "mount_holes": [], "hole_diameter_mm": 0.0
                }
            ),
            Component(
                name="Protoboard",
                category="default",
                spec_sheet={"vcc": 0.0, "logic": 0.0, "pins": 0},
                image_url="/protoboard.svg",
                footprint={
                    "width_mm": 165.0, "height_mm": 55.0, "depth_mm": 8.5,
                    "mount_holes": [], "hole_diameter_mm": 0.0
                }
            ),
            Component(
                name="LDR",
                category="sensor",
                spec_sheet={"vcc": 5.0, "logic": 5.0, "type": "analog", "pins": 2},
                image_url="/ldr.svg",
                footprint={
                    "width_mm": 5.0, "height_mm": 5.0, "depth_mm": 4.0,
                    "mount_holes": [], "hole_diameter_mm": 0.0
                }
            ),
            Component(
                name="DHT11",
                category="sensor",
                spec_sheet={"vcc": 5.0, "logic": 5.0, "type": "analog", "pins": 3},
                image_url="/dht11.svg",
                footprint={
                    "width_mm": 15.5, "height_mm": 12.0, "depth_mm": 5.5,
                    "mount_holes": [], "hole_diameter_mm": 0.0
                }
            ),
            Component(
                name="Sensor PIR HC-SR501",
                category="sensor",
                spec_sheet={"vcc": 5.0, "logic": 5.0, "type": "digital", "pins": 3},
                image_url="/sensor_pir_hc_sr501.svg",
                footprint={
                    "width_mm": 32.0, "height_mm": 24.0, "depth_mm": 18.0,
                    "mount_holes": [{"x": 4.0, "y": 4.0}, {"x": 28.0, "y": 20.0}],
                    "hole_diameter_mm": 2.0
                }
            )
        ]
        db.session.add_all(components)

        # Cria projeto experimental padrão com ID=1
        project = Project(
            name="Estúdio Inicial",
            description="Ambiente premium de simulação maker e robótica.",
            user_id=user.id,
            board_type="Raspberry Pi 4",
            circuit_data={"nodes": [], "edges": []},
            code_content=(
                "# Maker Lab Studio - Script Inicial\n"
                "import RPi.GPIO as GPIO\n"
                "import time\n\n"
                "PINO_MOTOR_ESQ = 9\n"
                "PINO_MOTOR_DIR = 10\n\n"
                "print('Robô Online (Física Ativa)...')\n"
                "while True:\n"
                "    time.sleep(0.1)\n"
            )
        )
        # Forçamos o ID do projeto a ser 1
        project.id = 1
        db.session.add(project)

        db.session.commit()
        print("[OK] Catálogo Premium, Usuário e Projeto Inicial injetados com sucesso!")

if __name__ == '__main__':
    seed_database()