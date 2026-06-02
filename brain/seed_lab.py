from simulation_gateway import db, app, Component, Project
from models import User

def seed_database():
    with app.app_context():
        db.create_all()

        # Limpa dados anteriores
        Component.query.delete()
        Project.query.delete()
        User.query.delete()

        # Cria usuário admin padrão
        user = User(username="admin", password="password123")
        db.session.add(user)
        db.session.flush() # Gera o ID do usuário

        # Catálogo
        components = [
            Component(
                name="Arduino Uno R3",
                category="board",
                spec_sheet={"vcc": 5.0, "logic": 5.0, "chip": "ATmega328P", "pins": 14},
                image_url="/arduino_uno.svg"
            ),
            Component(
                name="Raspberry Pi 4",
                category="board",
                spec_sheet={"vcc": 5.0, "logic": 3.3, "chip": "BCM2711", "pins": 40},
                image_url="/raspberry_pi_4.svg"
            ),
            Component(
                name="LED Vermelho",
                category="actuator",
                spec_sheet={"vcc": 2.0, "logic": 5.0, "color": "red", "pins": 2},
                image_url="/led_vermelho.svg"
            ),
            Component(
                name="Sensor Ultrassônico HC-SR04",
                category="sensor",
                spec_sheet={"vcc": 5.0, "logic": 5.0, "type": "distance", "pins": 4},
                image_url="/sensor_ultrassonico_hc_sr04.svg"
            ),
            Component(
                name="Micro Servo SG90",
                category="actuator",
                spec_sheet={"vcc": 5.0, "logic": 5.0, "type": "pwm", "pins": 3},
                image_url="/micro_servo_sg90.svg"
            ),
            Component(
                name="Motor DC",
                category="actuator",
                spec_sheet={"vcc": 6.0, "logic": 5.0, "type": "bipolar", "pins": 2},
                image_url="/motor_dc.svg"
            ),
            Component(
                name="Protoboard",
                category="default",
                spec_sheet={"vcc": 0.0, "logic": 0.0, "pins": 0},
                image_url="/protoboard.svg"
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
        print("✅ Catálogo Premium, Usuário e Projeto Inicial injetados com sucesso!")

if __name__ == '__main__':
    seed_database()